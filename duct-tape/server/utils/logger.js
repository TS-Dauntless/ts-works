'use strict';

const fs = require('fs');
const path = require('path');
const pino = require('pino');
const config = require('../config');

const LOGS_DIR = path.join(config.paths.root, 'logs');

// Ensure logs directory exists
if (!fs.existsSync(LOGS_DIR)) {
  fs.mkdirSync(LOGS_DIR, { recursive: true });
}

/**
 * Get today's date string for log file naming.
 */
function getDateStr() {
  return new Date().toISOString().split('T')[0];
}

/**
 * Get the current log file path (day-wise rotation).
 */
function getLogFilePath() {
  return path.join(LOGS_DIR, `server_${getDateStr()}.log`);
}

/**
 * Core pino logger — writes to both file (always) and console (dev).
 * Log files are named: server_YYYY-MM-DD.log
 */
const streams = [];

// Always write to daily log file
const fileDestination = pino.destination({
  dest: getLogFilePath(),
  sync: false,
  mkdir: true,
});
streams.push({ level: 'info', stream: fileDestination });

// In dev, also write to console with pretty printing
if (config.isDev) {
  streams.push({
    level: 'debug',
    stream: require('pino-pretty')({ colorize: true, translateTime: 'HH:MM:ss' }),
  });
}

const baseLogger = pino(
  {
    level: process.env.LOG_LEVEL || (config.isDev ? 'debug' : 'info'),
    base: { service: 'ts-works-api' },
    redact: ['req.headers.authorization', 'req.headers.cookie', 'body.password'],
    timestamp: pino.stdTimeFunctions.isoTime,
  },
  pino.multistream(streams)
);

/**
 * Rotate to new file at midnight.
 */
let currentDateStr = getDateStr();

function checkRotation() {
  const now = getDateStr();
  if (now !== currentDateStr) {
    currentDateStr = now;
    const newPath = getLogFilePath();
    fileDestination.reopen(newPath);
    baseLogger.info({ rotatedTo: newPath }, 'Log file rotated');
  }
}

setInterval(checkRotation, 60000).unref();

/**
 * Create a scoped logger for a source (lab-rat, ship, mothership, baseline).
 * Lab-rats and ships use this via ctx.log
 * 
 * @param {string} source - e.g. 'lab:experiment-echo', 'ship:ship1', 'mothership', 'baseline'
 * @param {object} requestMeta - { ip, method, path, requestId }
 */
function createScopedLogger(source, requestMeta = {}) {
  const child = baseLogger.child({
    source,
    ...(requestMeta.ip && { ip: requestMeta.ip }),
    ...(requestMeta.method && { method: requestMeta.method }),
    ...(requestMeta.endpoint && { endpoint: requestMeta.endpoint }),
    ...(requestMeta.requestId && { requestId: requestMeta.requestId }),
  });

  return {
    info: (msg, data = {}) => child.info(data, msg),
    warn: (msg, data = {}) => child.warn(data, msg),
    error: (msg, data = {}) => child.error(data, msg),
    debug: (msg, data = {}) => child.debug(data, msg),
  };
}

/**
 * Log an HTTP request — baseline log entry.
 * Format: type time ip method endpoint [source] status duration
 */
function logRequest(meta) {
  baseLogger.info({
    type: 'request',
    ip: meta.ip,
    method: meta.method,
    endpoint: meta.path,
    source: meta.source || 'baseline',
    status: meta.status,
    duration: meta.duration,
    requestId: meta.requestId,
  }, `${meta.method} ${meta.path} ${meta.status} ${meta.duration}ms [${meta.source || 'baseline'}]`);
}

module.exports = baseLogger;
module.exports.createScopedLogger = createScopedLogger;
module.exports.logRequest = logRequest;
module.exports.LOGS_DIR = LOGS_DIR;
module.exports.getDateStr = getDateStr;
