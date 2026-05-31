/**
 * Server Log Archival Script
 * 
 * Pushes completed (previous day) server log files to S3, then removes
 * local log files older than 7 days.
 * 
 * S3 Structure:
 *   s3://{bucket}/audit-logs/tsworks/YYYY/MM/DD/server_audit_YYYY-MM-DD_{timestamp}.log.gz
 * 
 * Usage:
 *   node archive-server-logs.js
 *   (Run daily via cron, e.g. at 00:05)
 * 
 * Environment:
 *   AWS_REGION       (default: us-east-1)
 *   S3_BUCKET        (required) — Target S3 bucket
 *   S3_PREFIX        (default: audit-logs/tsworks)
 *   LOGS_DIR         (default: ../../logs — relative to this script)
 *   RETENTION_DAYS   (default: 7) — Remove local files older than N days
 *   DRY_RUN          (default: false)
 */

const fs = require('fs');
const path = require('path');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { createGzip } = require('zlib');
const { pipeline } = require('stream/promises');
const { createReadStream } = require('fs');
const { PassThrough } = require('stream');

const S3_BUCKET = process.env.S3_BUCKET;
const S3_PREFIX = process.env.S3_PREFIX || 'audit-logs/tsworks';
const AWS_REGION = process.env.AWS_REGION || 'us-east-1';
const LOGS_DIR = process.env.LOGS_DIR || path.resolve(__dirname, '..', '..', '..', 'logs');
const RETENTION_DAYS = parseInt(process.env.RETENTION_DAYS || '7');
const DRY_RUN = process.env.DRY_RUN === 'true';

if (!S3_BUCKET && !DRY_RUN) {
  console.error('ERROR: S3_BUCKET environment variable is required (or set DRY_RUN=true)');
  process.exit(1);
}

const s3 = new S3Client({ region: AWS_REGION });

/**
 * Get all server log files in the logs directory.
 * Pattern: server_YYYY-MM-DD.log
 */
function getLogFiles() {
  if (!fs.existsSync(LOGS_DIR)) return [];
  return fs.readdirSync(LOGS_DIR)
    .filter(f => f.match(/^server_\d{4}-\d{2}-\d{2}\.log$/))
    .sort();
}

/**
 * Extract date from log filename.
 */
function getDateFromFilename(filename) {
  const match = filename.match(/^server_(\d{4}-\d{2}-\d{2})\.log$/);
  return match ? match[1] : null;
}

/**
 * Gzip a file and return the buffer.
 */
async function gzipFile(filePath) {
  const chunks = [];
  const gzip = createGzip();
  const input = createReadStream(filePath);
  const output = new PassThrough();

  output.on('data', chunk => chunks.push(chunk));
  await pipeline(input, gzip, output);
  return Buffer.concat(chunks);
}

/**
 * Upload gzipped log to S3.
 */
async function uploadToS3(buffer, dateStr) {
  const [year, month, day] = dateStr.split('-');
  const timestamp = Date.now();
  const key = `${S3_PREFIX}/${year}/${month}/${day}/server_audit_${dateStr}_${timestamp}.log.gz`;

  await s3.send(new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: 'application/gzip',
    ContentEncoding: 'gzip',
    Metadata: {
      'log-date': dateStr,
      'archived-at': new Date().toISOString(),
      'type': 'server-log',
    },
  }));

  return key;
}

/**
 * Check if a date string is older than N days from today.
 */
function isOlderThan(dateStr, days) {
  const logDate = new Date(dateStr + 'T00:00:00Z');
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - days);
  cutoff.setUTCHours(0, 0, 0, 0);
  return logDate < cutoff;
}

/**
 * Is the log file from a completed day (not today)?
 */
function isCompletedDay(dateStr) {
  const today = new Date().toISOString().split('T')[0];
  return dateStr < today;
}

async function main() {
  console.log('Server Log Archival');
  console.log(`  Logs dir: ${LOGS_DIR}`);
  console.log(`  S3 bucket: ${S3_BUCKET || '(dry run)'}`);
  console.log(`  S3 prefix: ${S3_PREFIX}`);
  console.log(`  Retention: ${RETENTION_DAYS} days`);
  console.log(`  Dry run: ${DRY_RUN}`);
  console.log('');

  const files = getLogFiles();
  if (files.length === 0) {
    console.log('✓ No log files found.');
    return;
  }

  console.log(`Found ${files.length} log file(s).\n`);

  let uploaded = 0;
  let removed = 0;

  for (const file of files) {
    const dateStr = getDateFromFilename(file);
    if (!dateStr) continue;

    const filePath = path.join(LOGS_DIR, file);
    const stats = fs.statSync(filePath);

    // Only archive completed days (not today's active log)
    if (isCompletedDay(dateStr)) {
      console.log(`  📅 ${dateStr} (${(stats.size / 1024).toFixed(1)} KB)`);

      if (!DRY_RUN) {
        const compressed = await gzipFile(filePath);
        const key = await uploadToS3(compressed, dateStr);
        console.log(`    → Uploaded: s3://${S3_BUCKET}/${key} (${(compressed.length / 1024).toFixed(1)} KB compressed)`);
      } else {
        console.log(`    → Would upload to S3 [DRY RUN]`);
      }
      uploaded++;
    }

    // Remove files older than retention period
    if (isOlderThan(dateStr, RETENTION_DAYS)) {
      if (!DRY_RUN) {
        fs.unlinkSync(filePath);
        console.log(`    🗑️  Removed local file (older than ${RETENTION_DAYS} days)`);
      } else {
        console.log(`    🗑️  Would remove (older than ${RETENTION_DAYS} days) [DRY RUN]`);
      }
      removed++;
    }
  }

  console.log(`\n✓ Done. Uploaded: ${uploaded}, Removed: ${removed}`);
}

main().catch(err => {
  console.error('FATAL:', err.message);
  process.exit(1);
});
