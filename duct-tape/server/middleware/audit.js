'use strict';

const logger = require('../utils/logger');
const { DatabaseClient } = require('../utils/db');

/**
 * Audit middleware — automatically logs mutating actions.
 * Fires after the response is sent (non-blocking).
 */
function auditMiddleware() {
  return (req, res, next) => {
    // Only audit mutating requests
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      return next();
    }

    // Capture the response finish event
    const startTime = Date.now();
    res.on('finish', () => {
      // Don't audit failed auth or validation
      if (res.statusCode === 401 || res.statusCode === 400) return;

      const auditEntry = {
        userId: req.user?.id || null,
        action: `${req.method.toLowerCase()}.${req.route?.path || req.path}`,
        entityType: extractEntityType(req.path),
        entityId: req.params?.id || null,
        ip: req.ip || req.socket.remoteAddress,
        userAgent: req.headers['user-agent'] || null,
        statusCode: res.statusCode,
        duration: Date.now() - startTime,
      };

      // Fire and forget — don't block response
      writeAuditLog(auditEntry).catch(err => {
        logger.error({ err, auditEntry }, 'Failed to write audit log');
      });
    });

    next();
  };
}

function extractEntityType(path) {
  // /api/mothership/users/123 → 'users'
  // /lab/experiment-a/analyze → 'analyze'
  const parts = path.split('/').filter(Boolean);
  // Skip 'api'/'lab', skip source name, get resource
  return parts[2] || parts[1] || 'unknown';
}

async function writeAuditLog(entry) {
  const db = new DatabaseClient({ requestId: 'audit-system' });
  await db.query(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address, user_agent, created_at)
     VALUES ($1, $2, $3, $4, $5::inet, $6, NOW())`,
    [entry.userId, entry.action, entry.entityType, entry.entityId, entry.ip, entry.userAgent]
  );
}

module.exports = auditMiddleware;
