/**
 * Audit Log Archival Script
 * 
 * Archives audit_logs from completed days (yesterday and older) to S3.
 * After successful upload, marks rows as archived.
 * Deletes rows from PostgreSQL that have been archived for more than 7 days.
 * 
 * S3 Structure:
 *   s3://{bucket}/audit-logs/tsworks/YYYY/MM/DD/postgres_audit_YYYY-MM-DD_{part}_{timestamp}.jsonl.gz
 * 
 * Usage:
 *   node archive-audit-logs.js
 *   (Run daily via cron, e.g. at 00:10 after midnight)
 * 
 * Environment:
 *   DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD — PostgreSQL connection
 *   AWS_REGION         (default: us-east-1)
 *   S3_BUCKET          (required) — Target S3 bucket
 *   S3_PREFIX          (default: audit-logs/tsworks)
 *   BATCH_SIZE         (default: 5000) — Rows per batch
 *   RETENTION_DAYS     (default: 7) — Delete archived rows older than N days
 *   DRY_RUN            (default: false) — If 'true', don't upload/mark/delete
 */

const { Client } = require('pg');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { createGzip } = require('zlib');
const { pipeline } = require('stream/promises');
const { Readable, PassThrough } = require('stream');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'ts_works',
  user: process.env.DB_USER || 'ts_works_admin',
  password: process.env.DB_PASSWORD || '',
};

const S3_BUCKET = process.env.S3_BUCKET;
const S3_PREFIX = process.env.S3_PREFIX || 'audit-logs/tsworks';
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || '5000');
const RETENTION_DAYS = parseInt(process.env.RETENTION_DAYS || '7');
const DRY_RUN = process.env.DRY_RUN === 'true';
const AWS_REGION = process.env.AWS_REGION || 'us-east-1';

if (!S3_BUCKET && !DRY_RUN) {
  console.error('ERROR: S3_BUCKET environment variable is required (or set DRY_RUN=true)');
  process.exit(1);
}

const s3 = new S3Client({ region: AWS_REGION });

async function getClient() {
  const client = new Client(DB_CONFIG);
  await client.connect();
  return client;
}

/**
 * Get distinct dates from completed days that have un-archived logs.
 * Only archives days that are fully completed (before today).
 */
async function getArchivableDates(client) {
  const result = await client.query(`
    SELECT DISTINCT DATE(created_at) as log_date
    FROM audit_logs
    WHERE archived_at IS NULL
      AND deleted_at IS NULL
      AND DATE(created_at) < CURRENT_DATE
    ORDER BY log_date ASC
  `);
  return result.rows.map(r => r.log_date);
}

/**
 * Fetch a batch of logs for a specific date
 */
async function fetchLogsForDate(client, date, offset) {
  const dateStr = date.toISOString().split('T')[0];
  const result = await client.query(`
    SELECT id, user_id, action, entity_type, entity_id,
           old_values, new_values, ip_address, user_agent, created_at
    FROM audit_logs
    WHERE archived_at IS NULL
      AND deleted_at IS NULL
      AND DATE(created_at) = $1
    ORDER BY created_at ASC
    LIMIT $2 OFFSET $3
  `, [dateStr, BATCH_SIZE, offset]);
  return result.rows;
}

/**
 * Convert rows to JSONL (newline-delimited JSON)
 */
function rowsToJsonl(rows) {
  return rows.map(row => JSON.stringify({
    id: row.id,
    user_id: row.user_id,
    action: row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    old_values: row.old_values,
    new_values: row.new_values,
    ip_address: row.ip_address,
    user_agent: row.user_agent,
    created_at: row.created_at,
  })).join('\n') + '\n';
}

/**
 * Gzip compress a string and return a Buffer
 */
async function gzipBuffer(data) {
  const chunks = [];
  const gzip = createGzip();
  const input = Readable.from([data]);
  const output = new PassThrough();
  
  output.on('data', chunk => chunks.push(chunk));
  
  await pipeline(input, gzip, output);
  return Buffer.concat(chunks);
}

/**
 * Upload gzipped JSONL to S3
 */
async function uploadToS3(buffer, date, partIndex) {
  const dateStr = date.toISOString().split('T')[0];
  const [year, month, day] = dateStr.split('-');
  const timestamp = Date.now();
  
  const key = `${S3_PREFIX}/${year}/${month}/${day}/postgres_audit_${dateStr}_${String(partIndex).padStart(3, '0')}_${timestamp}.jsonl.gz`;

  await s3.send(new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: 'application/gzip',
    ContentEncoding: 'gzip',
    Metadata: {
      'archive-date': dateStr,
      'row-count': String(buffer.rowCount || 0),
      'archived-at': new Date().toISOString(),
    },
  }));

  return key;
}

/**
 * Mark rows as archived in the database
 */
async function markArchived(client, ids) {
  if (ids.length === 0) return;
  
  // Batch in groups of 1000 for the IN clause
  for (let i = 0; i < ids.length; i += 1000) {
    const batch = ids.slice(i, i + 1000);
    await client.query(`
      UPDATE audit_logs
      SET archived_at = NOW()
      WHERE id = ANY($1::uuid[])
    `, [batch]);
  }
}

async function main() {
  console.log('Audit Log Archival');
  console.log(`  Batch size: ${BATCH_SIZE}`);
  console.log(`  S3 bucket: ${S3_BUCKET || '(dry run)'}`);
  console.log(`  S3 prefix: ${S3_PREFIX}`);
  console.log(`  Retention: ${RETENTION_DAYS} days (delete after)`);
  console.log(`  Dry run: ${DRY_RUN}`);
  console.log('');

  const client = await getClient();
  
  try {
    // === Phase 1: Archive completed days to S3 ===
    const dates = await getArchivableDates(client);

    if (dates.length === 0) {
      console.log('✓ No logs to archive.');
    } else {
      console.log(`Found ${dates.length} date(s) with archivable logs.\n`);

      let totalArchived = 0;

      for (const date of dates) {
        const dateStr = date.toISOString().split('T')[0];
        let offset = 0;
        let partIndex = 1;
        let dateTotal = 0;

        console.log(`  📅 ${dateStr}`);

        while (true) {
          const rows = await fetchLogsForDate(client, date, offset);
          if (rows.length === 0) break;

          const jsonl = rowsToJsonl(rows);
          const compressed = await gzipBuffer(jsonl);
          compressed.rowCount = rows.length;

          if (!DRY_RUN) {
            const key = await uploadToS3(compressed, date, partIndex);
            await markArchived(client, rows.map(r => r.id));
            console.log(`    → Part ${partIndex}: ${rows.length} rows → s3://${S3_BUCKET}/${key} (${(compressed.length / 1024).toFixed(1)} KB)`);
          } else {
            console.log(`    → Part ${partIndex}: ${rows.length} rows (${(compressed.length / 1024).toFixed(1)} KB compressed) [DRY RUN]`);
          }

          dateTotal += rows.length;
          offset += rows.length;
          partIndex++;
        }

        console.log(`    ✓ ${dateTotal} rows archived for ${dateStr}`);
        totalArchived += dateTotal;
      }

      console.log(`\n✓ Archival complete. Total: ${totalArchived} rows across ${dates.length} date(s).`);
    }

    // === Phase 2: Delete archived rows older than RETENTION_DAYS ===
    console.log(`\n--- Cleanup: removing archived rows older than ${RETENTION_DAYS} days ---`);

    if (!DRY_RUN) {
      const deleteResult = await client.query(`
        DELETE FROM audit_logs
        WHERE archived_at IS NOT NULL
          AND archived_at < NOW() - INTERVAL '${RETENTION_DAYS} days'
      `);
      console.log(`✓ Deleted ${deleteResult.rowCount} archived row(s) from PostgreSQL.`);
    } else {
      const countResult = await client.query(`
        SELECT COUNT(*) as cnt FROM audit_logs
        WHERE archived_at IS NOT NULL
          AND archived_at < NOW() - INTERVAL '${RETENTION_DAYS} days'
      `);
      console.log(`  Would delete ${countResult.rows[0].cnt} archived rows [DRY RUN]`);
    }
  } finally {
    await client.end();
  }
}

main().catch(err => {
  console.error('FATAL:', err.message);
  process.exit(1);
});
