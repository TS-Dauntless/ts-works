'use strict';

const jwt = require('jsonwebtoken');
const { parse: parseUrl } = require('url');
const config = require('../config');
const logger = require('../utils/logger');

/**
 * Authenticate a WebSocket upgrade request.
 * Token can come from:
 *   1. Query string: ?token=JWT
 *   2. Cookie: ts_session cookie
 *   3. Sec-WebSocket-Protocol header (for browser clients that can't set headers)
 *
 * @param {http.IncomingMessage} req - The upgrade request
 * @param {string} authLevel - 'public' | 'authenticated' | 'admin'
 * @returns {{ user: object|null, error: string|null }}
 */
function authenticateUpgrade(req, authLevel = 'authenticated') {
  // Public channels skip auth
  if (authLevel === 'public') {
    return { user: null, error: null };
  }

  let token = null;
  let source = null;

  // 1. Query string token
  const { query } = parseUrl(req.url, true);
  if (query && query.token) {
    token = query.token;
    source = 'query';
  }

  // 2. Cookie
  if (!token && req.headers.cookie) {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[config.cookie.name]) {
      token = cookies[config.cookie.name];
      source = 'cookie';
    }
  }

  // 3. Sec-WebSocket-Protocol (used as auth transport when headers aren't available)
  if (!token && req.headers['sec-websocket-protocol']) {
    const protocols = req.headers['sec-websocket-protocol'].split(',').map(p => p.trim());
    const authProtocol = protocols.find(p => p.startsWith('auth_'));
    if (authProtocol) {
      token = authProtocol.slice(5); // Remove 'auth_' prefix
      source = 'protocol';
    }
  }

  if (!token) {
    return { user: null, error: 'Authentication required' };
  }

  try {
    const payload = jwt.verify(token, config.jwt.accessSecret, {
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
    });

    const user = {
      id: payload.sub,
      email: payload.email,
      username: payload.username,
      roles: payload.roles || [],
      website: payload.website || 'mothership',
      tokenSource: source,
    };

    // Admin check
    if (authLevel === 'admin' && !user.roles.includes('admin')) {
      return { user: null, error: 'Insufficient permissions' };
    }

    return { user, error: null };
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return { user: null, error: 'Token expired' };
    }
    logger.warn({ err: err.message, source }, 'WS auth token verification failed');
    return { user: null, error: 'Invalid token' };
  }
}

/**
 * Simple cookie parser for raw cookie header string.
 */
function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  cookieHeader.split(';').forEach(pair => {
    const [key, ...val] = pair.trim().split('=');
    if (key) cookies[key] = decodeURIComponent(val.join('='));
  });
  return cookies;
}

module.exports = { authenticateUpgrade };
