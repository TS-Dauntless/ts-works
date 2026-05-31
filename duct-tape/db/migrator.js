/**
 * ts-works Database Migrator
 * 
 * Commands:
 *   node migrator.js up [--target=N]     Apply pending migrations (or up to version N)
 *   node migrator.js down [--target=N]   Rollback last migration (or down to version N)
 *   node migrator.js status              Show migration status
 *   node migrator.js create <name>       Create new migration files
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations', 'postgres');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'ts_works',
  user: process.env.DB_USER || 'ts_works_admin',
  password: process.env.DB_PASSWORD || 'ts_works_secure_pwd_2026',
};

async function getClient() {
  const client = new Client(DB_CONFIG);
  await client.connect();
  return client;
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name VARCHAR(256) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum VARCHAR(64) NOT NULL,
      execution_time_ms INTEGER NULL
    );
  `);
}

function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    return [];
  }
  const files = fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => f.match(/^V\d+__.*\.sql$/) && !f.includes('.down.'))
    .sort();

  return files.map(f => {
    const match = f.match(/^V(\d+)__(.+)\.sql$/);
    return {
      version: parseInt(match[1]),
      name: match[2].replace(/_/g, ' '),
      upFile: f,
      downFile: f.replace('.sql', '.down.sql'),
    };
  });
}

function fileChecksum(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  return crypto.createHash('sha256').update(content).digest('hex');
}

async function getAppliedMigrations(client) {
  const result = await client.query(
    'SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version'
  );
  return result.rows;
}

async function migrateUp(target) {
  const client = await getClient();
  try {
    await ensureMigrationsTable(client);
    const applied = await getAppliedMigrations(client);
    const appliedVersions = new Set(applied.map(r => r.version));
    const migrations = getMigrationFiles();

    const pending = migrations.filter(m => {
      if (appliedVersions.has(m.version)) return false;
      if (target !== undefined && m.version > target) return false;
      return true;
    });

    if (pending.length === 0) {
      console.log('✓ No pending migrations.');
      return;
    }

    console.log(`Applying ${pending.length} migration(s)...\n`);

    for (const migration of pending) {
      const filePath = path.join(MIGRATIONS_DIR, migration.upFile);
      const sql = fs.readFileSync(filePath, 'utf-8');
      const checksum = fileChecksum(filePath);

      console.log(`  ↑ V${String(migration.version).padStart(3, '0')} — ${migration.name}`);

      const start = Date.now();
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version, name, checksum, execution_time_ms) VALUES ($1, $2, $3, $4)',
          [migration.version, migration.name, checksum, Date.now() - start]
        );
        await client.query('COMMIT');
        console.log(`    ✓ Applied in ${Date.now() - start}ms`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`    ✗ FAILED: ${err.message}`);
        process.exit(1);
      }
    }

    console.log('\n✓ All migrations applied successfully.');
  } finally {
    await client.end();
  }
}

async function migrateDown(target) {
  const client = await getClient();
  try {
    await ensureMigrationsTable(client);
    const applied = await getAppliedMigrations(client);

    if (applied.length === 0) {
      console.log('✓ No migrations to rollback.');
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

    const migrations = getMigrationFiles();
    const migrationMap = new Map(migrations.map(m => [m.version, m]));

    console.log(`Rolling back ${toRollback.length} migration(s)...\n`);

    for (const record of toRollback) {
      const migration = migrationMap.get(record.version);
      if (!migration) {
        console.error(`  ✗ No migration file found for version ${record.version}`);
        process.exit(1);
      }

      const downPath = path.join(MIGRATIONS_DIR, migration.downFile);
      if (!fs.existsSync(downPath)) {
        console.error(`  ✗ No down migration file: ${migration.downFile}`);
        process.exit(1);
      }

      const sql = fs.readFileSync(downPath, 'utf-8');
      console.log(`  ↓ V${String(record.version).padStart(3, '0')} — ${migration.name}`);

      const start = Date.now();
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('DELETE FROM schema_migrations WHERE version = $1', [record.version]);
        await client.query('COMMIT');
        console.log(`    ✓ Rolled back in ${Date.now() - start}ms`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`    ✗ FAILED: ${err.message}`);
        process.exit(1);
      }
    }

    console.log('\n✓ Rollback complete.');
  } finally {
    await client.end();
  }
}

async function showStatus() {
  const client = await getClient();
  try {
    await ensureMigrationsTable(client);
    const applied = await getAppliedMigrations(client);
    const appliedVersions = new Set(applied.map(r => r.version));
    const migrations = getMigrationFiles();

    console.log('Migration Status\n');
    console.log('  Version | Status  | Name');
    console.log('  --------+---------+-----');

    for (const m of migrations) {
      const status = appliedVersions.has(m.version) ? '✓ applied' : '○ pending';
      console.log(`  V${String(m.version).padStart(3, '0')}    | ${status} | ${m.name}`);
    }

    const pending = migrations.filter(m => !appliedVersions.has(m.version));
    console.log(`\n  Total: ${migrations.length} | Applied: ${applied.length} | Pending: ${pending.length}`);
  } finally {
    await client.end();
  }
}

function createMigration(name) {
  if (!name) {
    console.error('Usage: node migrator.js create <migration_name>');
    process.exit(1);
  }

  if (!fs.existsSync(MIGRATIONS_DIR)) {
    fs.mkdirSync(MIGRATIONS_DIR, { recursive: true });
  }

  const migrations = getMigrationFiles();
  const nextVersion = migrations.length > 0
    ? Math.max(...migrations.map(m => m.version)) + 1
    : 1;

  const safeName = name.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const upFile = `V${String(nextVersion).padStart(3, '0')}__${safeName}.sql`;
  const downFile = `V${String(nextVersion).padStart(3, '0')}__${safeName}.down.sql`;

  fs.writeFileSync(path.join(MIGRATIONS_DIR, upFile), `-- Migration: ${name}\n-- Version: ${nextVersion}\n-- Created: ${new Date().toISOString()}\n\n`);
  fs.writeFileSync(path.join(MIGRATIONS_DIR, downFile), `-- Rollback: ${name}\n-- Version: ${nextVersion}\n-- Created: ${new Date().toISOString()}\n\n`);

  console.log(`Created migration V${String(nextVersion).padStart(3, '0')}:`);
  console.log(`  ↑ ${upFile}`);
  console.log(`  ↓ ${downFile}`);
}

// CLI
const [,, command, ...args] = process.argv;
const targetArg = args.find(a => a.startsWith('--target='));
const target = targetArg ? parseInt(targetArg.split('=')[1]) : undefined;

switch (command) {
  case 'up':
    migrateUp(target);
    break;
  case 'down':
    migrateDown(target);
    break;
  case 'status':
    showStatus();
    break;
  case 'create':
    createMigration(args.filter(a => !a.startsWith('--')).join(' '));
    break;
  default:
    console.log(`
ts-works Database Migrator

Commands:
  up [--target=N]     Apply pending migrations (or up to version N)
  down [--target=N]   Rollback last migration (or down to version N)
  status              Show applied/pending migrations
  create <name>       Create new migration files

Environment:
  DB_HOST       PostgreSQL host     (default: localhost)
  DB_PORT       PostgreSQL port     (default: 5432)
  DB_NAME       Database name       (default: ts_works)
  DB_USER       Database user       (default: ts_works_admin)
  DB_PASSWORD   Database password
`);
}
