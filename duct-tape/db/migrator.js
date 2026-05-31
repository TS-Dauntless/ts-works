/**
 * ts-works Multi-Source Database Migrator
 *
 * Supports migrations from multiple sources:
 *   - baseline (duct-tape/db/migrations/postgres/)
 *   - mothership (mothership/db/migrations/postgres/)
 *   - ships/{name} (ships/{name}/db/migrations/postgres/)
 *   - lab-rats/{name} (lab-rats/{name}/db/migrations/postgres/)
 *
 * Execution order: baseline → mothership → ships (alphabetical) → lab-rats (alphabetical)
 *
 * Commands:
 *   node migrator.js up [--source=X] [--name=Y] [--target=N]
 *   node migrator.js down [--source=X] [--name=Y] [--target=N]
 *   node migrator.js status [--source=X] [--name=Y]
 *   node migrator.js create <description> [--source=X] [--name=Y]
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = path.resolve(__dirname, '..', '..');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'ts_works',
  user: process.env.DB_USER || 'ts_works_admin',
  password: process.env.DB_PASSWORD || 'ts_works_secure_pwd_2026',
};

// Source execution order
const SOURCE_ORDER = ['baseline', 'mothership', 'ships', 'lab-rats'];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getClient() {
  const client = new Client(DB_CONFIG);
  await client.connect();
  return client;
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      source VARCHAR(32) NOT NULL DEFAULT 'baseline',
      source_name VARCHAR(128) NOT NULL DEFAULT 'core',
      version INTEGER NOT NULL,
      name VARCHAR(256) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum VARCHAR(64) NOT NULL,
      execution_time_ms INTEGER NULL,
      PRIMARY KEY (source, source_name, version)
    );
  `);
}

function fileChecksum(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  return crypto.createHash('sha256').update(content).digest('hex');
}

// ---------------------------------------------------------------------------
// Source Discovery
// ---------------------------------------------------------------------------

/**
 * Discover all migration sources in the workspace.
 * Returns array of { source, sourceName, migrationsDir }
 */
function discoverSources() {
  const sources = [];

  // 1. Baseline: duct-tape/db/migrations/postgres/
  const baselineDir = path.join(ROOT_DIR, 'duct-tape', 'db', 'migrations', 'postgres');
  if (fs.existsSync(baselineDir)) {
    sources.push({ source: 'baseline', sourceName: 'core', migrationsDir: baselineDir });
  }

  // 2. Mothership: mothership/db/migrations/postgres/
  const mothershipDir = path.join(ROOT_DIR, 'mothership', 'db', 'migrations', 'postgres');
  if (fs.existsSync(mothershipDir)) {
    sources.push({ source: 'mothership', sourceName: 'mothership', migrationsDir: mothershipDir });
  }

  // 3. Ships: ships/{name}/db/migrations/postgres/
  const shipsRoot = path.join(ROOT_DIR, 'ships');
  if (fs.existsSync(shipsRoot)) {
    const shipDirs = fs.readdirSync(shipsRoot)
      .filter(d => fs.statSync(path.join(shipsRoot, d)).isDirectory())
      .sort();
    for (const name of shipDirs) {
      const dir = path.join(shipsRoot, name, 'db', 'migrations', 'postgres');
      if (fs.existsSync(dir)) {
        sources.push({ source: 'ships', sourceName: name, migrationsDir: dir });
      }
    }
  }

  // 4. Lab-rats: lab-rats/{name}/db/migrations/postgres/
  const labRatsRoot = path.join(ROOT_DIR, 'lab-rats');
  if (fs.existsSync(labRatsRoot)) {
    const ratDirs = fs.readdirSync(labRatsRoot)
      .filter(d => fs.statSync(path.join(labRatsRoot, d)).isDirectory())
      .sort();
    for (const name of ratDirs) {
      const dir = path.join(labRatsRoot, name, 'db', 'migrations', 'postgres');
      if (fs.existsSync(dir)) {
        sources.push({ source: 'lab-rats', sourceName: name, migrationsDir: dir });
      }
    }
  }

  // Sort by execution order
  sources.sort((a, b) => {
    const orderA = SOURCE_ORDER.indexOf(a.source);
    const orderB = SOURCE_ORDER.indexOf(b.source);
    if (orderA !== orderB) return orderA - orderB;
    return a.sourceName.localeCompare(b.sourceName);
  });

  return sources;
}

/**
 * Get migration files for a single source directory.
 */
function getMigrationFiles(migrationsDir) {
  if (!fs.existsSync(migrationsDir)) return [];

  const files = fs.readdirSync(migrationsDir)
    .filter(f => f.match(/^V\d+__.*\.sql$/) && !f.includes('.down.'))
    .sort();

  return files.map(f => {
    const match = f.match(/^V(\d+)__(.+)\.sql$/);
    return {
      version: parseInt(match[1]),
      name: match[2].replace(/_/g, ' '),
      upFile: path.join(migrationsDir, f),
      downFile: path.join(migrationsDir, f.replace('.sql', '.down.sql')),
    };
  });
}

// ---------------------------------------------------------------------------
// Applied Migrations Queries
// ---------------------------------------------------------------------------

async function getAppliedMigrations(client, source, sourceName) {
  let query = 'SELECT source, source_name, version, name, checksum, applied_at FROM schema_migrations';
  const params = [];

  if (source) {
    query += ' WHERE source = $1';
    params.push(source);
    if (sourceName) {
      query += ' AND source_name = $2';
      params.push(sourceName);
    }
  }

  query += ' ORDER BY source, source_name, version';
  const result = await client.query(query, params);
  return result.rows;
}

function appliedKey(source, sourceName, version) {
  return `${source}:${sourceName}:${version}`;
}

// ---------------------------------------------------------------------------
// Ships ↔ Lab-Rats Graduation Detection
// ---------------------------------------------------------------------------

/**
 * When migrating a ship, check if a lab-rat with the same name exists.
 * Returns { graduated: boolean, labRatHasMigrations: boolean }
 */
async function checkGraduation(client, shipName) {
  // Check if lab-rats/{shipName} folder exists
  const labRatDir = path.join(ROOT_DIR, 'lab-rats', shipName, 'db', 'migrations', 'postgres');
  const labRatFolderExists = fs.existsSync(labRatDir);

  // Check if lab-rats/{shipName} has applied migrations in DB
  const result = await client.query(
    'SELECT COUNT(*) as cnt FROM schema_migrations WHERE source = $1 AND source_name = $2',
    ['lab-rats', shipName]
  );
  const labRatHasMigrations = parseInt(result.rows[0].cnt) > 0;

  return { graduated: labRatFolderExists || labRatHasMigrations, labRatHasMigrations };
}

// ---------------------------------------------------------------------------
// Orphan Detection
// ---------------------------------------------------------------------------

/**
 * Find applied migrations that have no matching source folder.
 */
function detectOrphans(appliedRows, discoveredSources) {
  const knownKeys = new Set();
  for (const src of discoveredSources) {
    knownKeys.add(`${src.source}:${src.sourceName}`);
  }

  const orphans = [];
  for (const row of appliedRows) {
    const key = `${row.source}:${row.source_name}`;
    if (!knownKeys.has(key)) {
      orphans.push(row);
    }
  }
  return orphans;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

async function migrateUp(filterSource, filterName, target) {
  const client = await getClient();
  try {
    await ensureMigrationsTable(client);

    const allApplied = await getAppliedMigrations(client);
    const appliedSet = new Set(allApplied.map(r => appliedKey(r.source, r.source_name, r.version)));

    let sources = discoverSources();

    // Filter if specified
    if (filterSource) {
      sources = sources.filter(s => s.source === filterSource);
      if (filterName) {
        sources = sources.filter(s => s.sourceName === filterName);
      }
    }

    if (sources.length === 0) {
      console.log('✓ No migration sources found matching filter.');
      return;
    }

    let totalApplied = 0;

    for (const src of sources) {
      const migrations = getMigrationFiles(src.migrationsDir);
      const pending = migrations.filter(m => {
        if (appliedSet.has(appliedKey(src.source, src.sourceName, m.version))) return false;
        if (target !== undefined && m.version > target) return false;
        return true;
      });

      if (pending.length === 0) continue;

      // Ships graduation check
      if (src.source === 'ships') {
        const { graduated, labRatHasMigrations } = await checkGraduation(client, src.sourceName);
        if (graduated) {
          console.log(`  ⚡ ships/${src.sourceName}: Graduated from lab-rats (lab-rat migrations ${labRatHasMigrations ? 'found in DB' : 'folder exists'})`);
        } else {
          // Check if there's no lab-rat folder at all — orphan heads up
          const labRatDir = path.join(ROOT_DIR, 'lab-rats', src.sourceName);
          if (!fs.existsSync(labRatDir)) {
            console.log(`  ⚠ ships/${src.sourceName}: No matching lab-rat found (orphaned — never went through lab-rats)`);
          }
        }
      }

      const label = src.source === 'baseline' ? 'baseline/core' : `${src.source}/${src.sourceName}`;
      console.log(`\n  [${label}] Applying ${pending.length} migration(s)...\n`);

      for (const migration of pending) {
        const sql = fs.readFileSync(migration.upFile, 'utf-8');
        const checksum = fileChecksum(migration.upFile);

        console.log(`    ↑ V${String(migration.version).padStart(3, '0')} — ${migration.name}`);

        const start = Date.now();
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query(
            'INSERT INTO schema_migrations (source, source_name, version, name, checksum, execution_time_ms) VALUES ($1, $2, $3, $4, $5, $6)',
            [src.source, src.sourceName, migration.version, migration.name, checksum, Date.now() - start]
          );
          await client.query('COMMIT');
          console.log(`      ✓ Applied in ${Date.now() - start}ms`);
          totalApplied++;
        } catch (err) {
          await client.query('ROLLBACK');
          console.error(`      ✗ FAILED: ${err.message}`);
          process.exit(1);
        }
      }
    }

    if (totalApplied === 0) {
      console.log('✓ No pending migrations.');
    } else {
      console.log(`\n✓ ${totalApplied} migration(s) applied successfully.`);
    }
  } finally {
    await client.end();
  }
}

async function migrateDown(filterSource, filterName, target) {
  const client = await getClient();
  try {
    await ensureMigrationsTable(client);

    // Must specify source for down (safety measure)
    if (!filterSource) {
      console.error('Error: --source is required for down migrations (safety measure).');
      console.error('Usage: node migrator.js down --source=baseline [--name=core] [--target=N]');
      process.exit(1);
    }

    const applied = await getAppliedMigrations(client, filterSource, filterName);

    if (applied.length === 0) {
      console.log('✓ No migrations to rollback for this source.');
      return;
    }

    // Determine which to rollback
    let toRollback;
    if (target !== undefined) {
      toRollback = applied.filter(r => r.version > target).reverse();
    } else {
      toRollback = [applied[applied.length - 1]];
    }

    if (toRollback.length === 0) {
      console.log('✓ Nothing to rollback.');
      return;
    }

    // Find the matching source directory
    const sources = discoverSources();
    const matchedSource = sources.find(s => s.source === filterSource && (!filterName || s.sourceName === filterName));

    if (!matchedSource) {
      console.error(`Error: No migration source found for ${filterSource}/${filterName || '*'}`);
      process.exit(1);
    }

    const migrations = getMigrationFiles(matchedSource.migrationsDir);
    const migrationMap = new Map(migrations.map(m => [m.version, m]));

    const label = matchedSource.source === 'baseline' ? 'baseline/core' : `${matchedSource.source}/${matchedSource.sourceName}`;
    console.log(`\n  [${label}] Rolling back ${toRollback.length} migration(s)...\n`);

    for (const record of toRollback) {
      const migration = migrationMap.get(record.version);
      if (!migration) {
        console.error(`    ✗ No migration file found for version ${record.version}`);
        process.exit(1);
      }

      if (!fs.existsSync(migration.downFile)) {
        console.error(`    ✗ No down migration file: ${migration.downFile}`);
        process.exit(1);
      }

      const sql = fs.readFileSync(migration.downFile, 'utf-8');
      console.log(`    ↓ V${String(record.version).padStart(3, '0')} — ${migration.name}`);

      const start = Date.now();
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'DELETE FROM schema_migrations WHERE source = $1 AND source_name = $2 AND version = $3',
          [matchedSource.source, matchedSource.sourceName, record.version]
        );
        await client.query('COMMIT');
        console.log(`      ✓ Rolled back in ${Date.now() - start}ms`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`      ✗ FAILED: ${err.message}`);
        process.exit(1);
      }
    }

    console.log('\n✓ Rollback complete.');
  } finally {
    await client.end();
  }
}

async function showStatus(filterSource, filterName) {
  const client = await getClient();
  try {
    await ensureMigrationsTable(client);

    const allApplied = await getAppliedMigrations(client);
    const appliedSet = new Set(allApplied.map(r => appliedKey(r.source, r.source_name, r.version)));

    let sources = discoverSources();

    if (filterSource) {
      sources = sources.filter(s => s.source === filterSource);
      if (filterName) {
        sources = sources.filter(s => s.sourceName === filterName);
      }
    }

    console.log('Migration Status\n');

    let totalMigrations = 0;
    let totalApplied = 0;
    let totalPending = 0;

    for (const src of sources) {
      const label = src.source === 'baseline' ? 'baseline/core' : `${src.source}/${src.sourceName}`;
      const migrations = getMigrationFiles(src.migrationsDir);

      if (migrations.length === 0) continue;

      console.log(`  [${label}]`);
      console.log('    Version | Status    | Name');
      console.log('    --------+-----------+-----');

      for (const m of migrations) {
        const key = appliedKey(src.source, src.sourceName, m.version);
        const status = appliedSet.has(key) ? '✓ applied' : '○ pending';
        console.log(`    V${String(m.version).padStart(3, '0')}    | ${status} | ${m.name}`);
        totalMigrations++;
        if (appliedSet.has(key)) totalApplied++;
        else totalPending++;
      }
      console.log('');
    }

    // Orphan detection
    const orphans = detectOrphans(allApplied, sources);
    if (orphans.length > 0) {
      console.log('  ⚠ ORPHANED MIGRATIONS (applied but source folder missing):');
      for (const o of orphans) {
        console.log(`    ${o.source}/${o.source_name} V${String(o.version).padStart(3, '0')} — ${o.name}`);
      }
      console.log('');
    }

    console.log(`  Total: ${totalMigrations} | Applied: ${totalApplied} | Pending: ${totalPending}`);
    if (orphans.length > 0) {
      console.log(`  Orphaned: ${orphans.length}`);
    }
  } finally {
    await client.end();
  }
}

function createMigration(description, filterSource, filterName) {
  if (!description) {
    console.error('Usage: node migrator.js create <description> [--source=X] [--name=Y]');
    process.exit(1);
  }

  // Default to baseline/core if not specified
  const source = filterSource || 'baseline';
  const sourceName = filterName || (source === 'baseline' ? 'core' : null);

  if (!sourceName) {
    console.error('Error: --name is required for non-baseline sources.');
    console.error('Example: node migrator.js create "add users table" --source=ships --name=my-ship');
    process.exit(1);
  }

  // Resolve migrations directory
  let migrationsDir;
  switch (source) {
    case 'baseline':
      migrationsDir = path.join(ROOT_DIR, 'duct-tape', 'db', 'migrations', 'postgres');
      break;
    case 'mothership':
      migrationsDir = path.join(ROOT_DIR, 'mothership', 'db', 'migrations', 'postgres');
      break;
    case 'ships':
      migrationsDir = path.join(ROOT_DIR, 'ships', sourceName, 'db', 'migrations', 'postgres');
      break;
    case 'lab-rats':
      migrationsDir = path.join(ROOT_DIR, 'lab-rats', sourceName, 'db', 'migrations', 'postgres');
      break;
    default:
      console.error(`Error: Unknown source "${source}". Must be: baseline, mothership, ships, or lab-rats`);
      process.exit(1);
  }

  if (!fs.existsSync(migrationsDir)) {
    fs.mkdirSync(migrationsDir, { recursive: true });
  }

  const migrations = getMigrationFiles(migrationsDir);
  const nextVersion = migrations.length > 0
    ? Math.max(...migrations.map(m => m.version)) + 1
    : 1;

  const safeName = description.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const upFileName = `V${String(nextVersion).padStart(3, '0')}__${safeName}.sql`;
  const downFileName = `V${String(nextVersion).padStart(3, '0')}__${safeName}.down.sql`;

  const header = `-- Migration: ${description}\n-- Source: ${source}/${sourceName}\n-- Version: ${nextVersion}\n-- Created: ${new Date().toISOString().split('T')[0]}\n\n`;
  const downHeader = `-- Rollback: ${description}\n-- Source: ${source}/${sourceName}\n-- Version: ${nextVersion}\n-- Created: ${new Date().toISOString().split('T')[0]}\n\n`;

  fs.writeFileSync(path.join(migrationsDir, upFileName), header);
  fs.writeFileSync(path.join(migrationsDir, downFileName), downHeader);

  const label = source === 'baseline' ? 'baseline/core' : `${source}/${sourceName}`;
  console.log(`Created migration V${String(nextVersion).padStart(3, '0')} for [${label}]:`);
  console.log(`  ↑ ${path.relative(ROOT_DIR, path.join(migrationsDir, upFileName))}`);
  console.log(`  ↓ ${path.relative(ROOT_DIR, path.join(migrationsDir, downFileName))}`);
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const [,, command, ...args] = process.argv;

function getArg(name) {
  const arg = args.find(a => a.startsWith(`--${name}=`));
  return arg ? arg.split('=').slice(1).join('=') : undefined;
}

const filterSource = getArg('source');
const filterName = getArg('name');
const target = getArg('target') !== undefined ? parseInt(getArg('target')) : undefined;

switch (command) {
  case 'up':
    migrateUp(filterSource, filterName, target);
    break;
  case 'down':
    migrateDown(filterSource, filterName, target);
    break;
  case 'status':
    showStatus(filterSource, filterName);
    break;
  case 'create':
    createMigration(args.filter(a => !a.startsWith('--')).join(' '), filterSource, filterName);
    break;
  default:
    console.log(`
ts-works Multi-Source Database Migrator

Commands:
  up [options]              Apply pending migrations
  down [options]            Rollback migrations (--source required)
  status [options]          Show migration status
  create <desc> [options]   Create new migration files

Options:
  --source=X    Filter by source (baseline, mothership, ships, lab-rats)
  --name=Y      Filter by source name (core, mothership, ship-name, rat-name)
  --target=N    Apply/rollback up to version N

Execution Order:
  baseline/core → mothership → ships (alphabetical) → lab-rats (alphabetical)

Migration Directories:
  baseline:    duct-tape/db/migrations/postgres/
  mothership:  mothership/db/migrations/postgres/
  ships:       ships/{name}/db/migrations/postgres/
  lab-rats:    lab-rats/{name}/db/migrations/postgres/

Ships Graduation:
  When migrating a ship, the migrator checks if a lab-rat with the same
  name exists (graduated from lab-rats to ships). If no lab-rat exists,
  an orphan warning is shown.

Environment:
  DB_HOST       PostgreSQL host     (default: localhost)
  DB_PORT       PostgreSQL port     (default: 5432)
  DB_NAME       Database name       (default: ts_works)
  DB_USER       Database user       (default: ts_works_admin)
  DB_PASSWORD   Database password
`);
}
