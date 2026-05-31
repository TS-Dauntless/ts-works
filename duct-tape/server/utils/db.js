'use strict';

const { Pool } = require('pg');
const config = require('../config');
const logger = require('./logger');

let pool = null;

function getPool() {
  if (!pool) {
    pool = new Pool(config.db);

    pool.on('error', (err) => {
      logger.error({ err }, 'Unexpected database pool error');
    });

    pool.on('connect', () => {
      logger.debug('New database connection established');
    });
  }
  return pool;
}

/**
 * Database client wrapper with audit-aware query logging.
 * Lab-rats and ships get this via ctx.db
 */
class DatabaseClient {
  constructor(requestMeta = {}) {
    this.pool = getPool();
    this.requestMeta = requestMeta; // { userId, requestId, ip }
  }

  /**
   * Execute a parameterized query.
   * @param {string} text - SQL query with $1, $2, etc. placeholders
   * @param {Array} params - Parameter values
   */
  async query(text, params = []) {
    const start = Date.now();
    const result = await this.pool.query(text, params);
    const duration = Date.now() - start;

    logger.debug({
      query: text.substring(0, 200),
      duration,
      rows: result.rowCount,
      requestId: this.requestMeta.requestId,
    }, 'db query');

    return result;
  }

  /**
   * Get a dedicated client from the pool (for transactions).
   */
  async getClient() {
    const client = await this.pool.connect();
    return client;
  }

  /**
   * Execute a function within a transaction.
   */
  async transaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

/**
 * Gracefully close all connections.
 */
async function shutdown() {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('Database pool closed');
  }
}

module.exports = { DatabaseClient, getPool, shutdown };
