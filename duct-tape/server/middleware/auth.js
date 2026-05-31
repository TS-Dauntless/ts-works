'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const logger = require('../utils/logger');

/**
 * Authentication middleware.
 * Supports both:
 * - Bearer JWT tokens (for API clients)
 * - Session cookies (for web clients)
 * 
 * @param {'public'|'authenticated'|'admin'} level - Required auth level
 */
function authMiddleware(level = 'authenticated') {
  return async (req, res, next) => {
    // Public routes skip auth entirely
    if (level === 'public') {
      req.user = null;
      return next();
    }

    let token = null;
    let source = null;

    // Try Bearer token first
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
      source = 'bearer';
    }

    // Fall back to cookie
    if (!token && req.cookies && req.cookies[config.cookie.name]) {
      token = req.cookies[config.cookie.name];
      source = 'cookie';
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        error: { message: 'Authentication required', statusCode: 401 },
        meta: { timestamp: new Date().toISOString() },
      });
    }

    try {
      const payload = jwt.verify(token, config.jwt.accessSecret, {
        issuer: config.jwt.issuer,
        audience: config.jwt.audience,
      });

      req.user = {
        id: payload.sub,
        email: payload.email,
        username: payload.username,
        roles: payload.roles || [],
        website: payload.website || 'mothership',
        tokenSource: source,
      };

      // Admin check
      if (level === 'admin' && !req.user.roles.includes('admin')) {
        return res.status(403).json({
          success: false,
          error: { message: 'Insufficient permissions', statusCode: 403 },
          meta: { timestamp: new Date().toISOString() },
        });
      }

      next();
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          error: { message: 'Token expired', statusCode: 401, code: 'TOKEN_EXPIRED' },
          meta: { timestamp: new Date().toISOString() },
        });
      }

      logger.warn({ err: err.message, source }, 'Auth token verification failed');
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid token', statusCode: 401 },
        meta: { timestamp: new Date().toISOString() },
      });
    }
  };
}

module.exports = authMiddleware;
