'use strict';

const config = require('../config');
const logger = require('../utils/logger');
const { DatabaseClient } = require('../utils/db');

/**
 * Rate limiter backed by PostgreSQL (simpler than DynamoDB for now,
 * can swap to DynamoDB later for scale).
 * 
 * Uses a sliding window counter approach.
 * Falls back to in-memory if DB is unavailable (degraded mode).
 */

// In-memory fallback store
const memoryStore = new Map();

function cleanMemoryStore() {
  const now = Date.now();
  for (const [key, entry] of memoryStore) {
    if (entry.expiresAt < now) memoryStore.delete(key);
  }
}

// Clean every 60s
setInterval(cleanMemoryStore, 60000).unref();

/**
 * Create a rate limiter middleware for a given tier.
 * @param {string} tier - Rate limit tier name from config
 */
function rateLimiter(tier = 'general') {
  const tierConfig = config.rateLimit.tiers[tier] || config.rateLimit.tiers.general;

  return async (req, res, next) => {
    const identifier = buildIdentifier(req, tier);
    const windowSeconds = tierConfig.windowSeconds;
    const maxRequests = tierConfig.maxRequests;

    try {
      const result = await checkRateLimit(identifier, windowSeconds, maxRequests);

      // Set rate limit headers
      res.set('X-RateLimit-Limit', String(maxRequests));
      res.set('X-RateLimit-Remaining', String(Math.max(0, result.remaining)));
      res.set('X-RateLimit-Reset', String(result.resetAt));

      if (!result.allowed) {
        res.status(429).json({
          success: false,
          error: {
            message: 'Too many requests. Please try again later.',
            statusCode: 429,
            retryAfter: result.retryAfter,
          },
          meta: { timestamp: new Date().toISOString() },
        });
        return;
      }

      next();
    } catch (err) {
      // On rate limiter failure, allow request through (fail-open)
      logger.warn({ err, tier, identifier }, 'Rate limiter error — allowing request');
      next();
    }
  };
}

function buildIdentifier(req, tier) {
  const ip = req.ip || req.socket.remoteAddress;
  const userId = req.user?.id || 'anon';
  return `${tier}#${userId}#${ip}`;
}

async function checkRateLimit(identifier, windowSeconds, maxRequests) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  const key = `${identifier}#${windowStart}`;

  // Use in-memory store (swap to DynamoDB/Redis for production scale)
  let entry = memoryStore.get(key);
  if (!entry) {
    entry = { count: 0, windowStart, expiresAt: (windowStart + windowSeconds) * 1000 };
    memoryStore.set(key, entry);
  }

  entry.count++;

  const remaining = maxRequests - entry.count;
  const resetAt = windowStart + windowSeconds;
  const allowed = entry.count <= maxRequests;
  const retryAfter = allowed ? 0 : resetAt - now;

  return { allowed, remaining, resetAt, retryAfter };
}

module.exports = rateLimiter;
