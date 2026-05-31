'use strict';

const argon2 = require('argon2');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../config');
const { DatabaseClient } = require('../utils/db');
const logger = require('../utils/logger');

/**
 * POST /auth/signup
 * Creates user, credentials, profile, and issues tokens.
 * Skips email OTP verification — user starts as 'active' immediately.
 */
exports.signup = async (ctx) => {
  const { email, username, password, website } = ctx.body;
  const db = ctx.db;

  // Check for existing email or username
  const existing = await db.query(
    `SELECT 
       (SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL) as email_exists,
       (SELECT id FROM users WHERE username = $2 AND deleted_at IS NULL) as username_exists`,
    [email, username]
  );

  const row = existing.rows[0];
  if (row.email_exists) {
    const err = new Error('Email already registered');
    err.statusCode = 409;
    throw err;
  }
  if (row.username_exists) {
    const err = new Error('Username already taken');
    err.statusCode = 409;
    throw err;
  }

  // Hash password with argon2id
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  // Create user + credentials + profile in a transaction
  const result = await db.transaction(async (client) => {
    // Create user (status 'active' — skipping email verification for now)
    const userResult = await client.query(
      `INSERT INTO users (email, username, status, origin_website, email_verified_at, created_at, updated_at)
       VALUES ($1, $2, 'active', $3, NOW(), NOW(), NOW())
       RETURNING id, email, username, status, origin_website, created_at`,
      [email, username, website]
    );
    const user = userResult.rows[0];

    // Create credentials
    await client.query(
      `INSERT INTO user_credentials (user_id, password_hash, algorithm, last_changed_at, created_at, updated_at)
       VALUES ($1, $2, 'argon2id', NOW(), NOW(), NOW())`,
      [user.id, passwordHash]
    );

    // Create empty profile
    await client.query(
      `INSERT INTO user_profiles (user_id, created_at, updated_at)
       VALUES ($1, NOW(), NOW())`,
      [user.id]
    );

    // Assign default 'member' role if it exists
    await client.query(
      `INSERT INTO user_roles (user_id, role_id, created_at)
       SELECT $1, id, NOW() FROM roles WHERE name = 'member' AND deleted_at IS NULL
       LIMIT 1`,
      [user.id]
    );

    return user;
  });

  // Issue tokens
  const tokens = issueTokens(result);

  // Record login attempt (success)
  recordLoginAttempt(result.id, email, website, ctx.ip, ctx.headers['user-agent'], true);

  ctx.log.info('User signed up', { userId: result.id, website });

  return {
    _statusCode: 201,
    user: {
      id: result.id,
      email: result.email,
      username: result.username,
      status: result.status,
      originWebsite: result.origin_website,
      createdAt: result.created_at,
    },
    tokens,
  };
};

/**
 * POST /auth/login
 * Validates credentials and issues tokens.
 */
exports.login = async (ctx) => {
  const { email, password, website } = ctx.body;
  const db = ctx.db;

  // Find user + credentials
  const result = await db.query(
    `SELECT u.id, u.email, u.username, u.status, u.origin_website,
            uc.password_hash, uc.algorithm
     FROM users u
     JOIN user_credentials uc ON uc.user_id = u.id AND uc.deleted_at IS NULL
     WHERE u.email = $1 AND u.deleted_at IS NULL`,
    [email]
  );

  if (result.rows.length === 0) {
    recordLoginAttempt(null, email, website, ctx.ip, ctx.headers['user-agent'], false, 'user_not_found');
    const err = new Error('Invalid email or password');
    err.statusCode = 401;
    throw err;
  }

  const user = result.rows[0];

  // Check account status
  if (user.status === 'suspended') {
    recordLoginAttempt(user.id, email, website, ctx.ip, ctx.headers['user-agent'], false, 'account_suspended');
    const err = new Error('Account suspended');
    err.statusCode = 403;
    throw err;
  }
  if (user.status === 'deactivated') {
    recordLoginAttempt(user.id, email, website, ctx.ip, ctx.headers['user-agent'], false, 'account_deactivated');
    const err = new Error('Account deactivated');
    err.statusCode = 403;
    throw err;
  }

  // Verify password
  const valid = await argon2.verify(user.password_hash, password);
  if (!valid) {
    recordLoginAttempt(user.id, email, website, ctx.ip, ctx.headers['user-agent'], false, 'invalid_password');
    const err = new Error('Invalid email or password');
    err.statusCode = 401;
    throw err;
  }

  // Fetch roles
  const rolesResult = await db.query(
    `SELECT r.name FROM roles r
     JOIN user_roles ur ON ur.role_id = r.id AND ur.deleted_at IS NULL
     WHERE ur.user_id = $1 AND r.deleted_at IS NULL`,
    [user.id]
  );
  const roles = rolesResult.rows.map(r => r.name);

  // Issue tokens
  const tokens = issueTokens({ ...user, roles });

  // Record successful login
  recordLoginAttempt(user.id, email, website, ctx.ip, ctx.headers['user-agent'], true);

  // Update website activity
  updateWebsiteActivity(user.id, website);

  ctx.log.info('User logged in', { userId: user.id, website });

  return {
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      status: user.status,
      roles,
    },
    tokens,
  };
};

/**
 * POST /auth/refresh
 * Issues new access token from a valid refresh token.
 */
exports.refresh = async (ctx) => {
  const { refreshToken } = ctx.body;

  try {
    const payload = jwt.verify(refreshToken, config.jwt.refreshSecret, {
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
    });

    if (payload.type !== 'refresh') {
      const err = new Error('Invalid token type');
      err.statusCode = 401;
      throw err;
    }

    // Issue new access token (not a new refresh token — those are single-use in production)
    const accessToken = jwt.sign(
      {
        sub: payload.sub,
        email: payload.email,
        username: payload.username,
        roles: payload.roles || [],
        website: payload.website || 'mothership',
        type: 'access',
      },
      config.jwt.accessSecret,
      {
        expiresIn: config.jwt.accessExpiresIn,
        issuer: config.jwt.issuer,
        audience: config.jwt.audience,
      }
    );

    return { accessToken, expiresIn: config.jwt.accessExpiresIn };
  } catch (err) {
    if (err.statusCode) throw err;
    if (err.name === 'TokenExpiredError') {
      const error = new Error('Refresh token expired — please login again');
      error.statusCode = 401;
      throw error;
    }
    const error = new Error('Invalid refresh token');
    error.statusCode = 401;
    throw error;
  }
};

/**
 * POST /auth/logout
 * Invalidates the session. (Stateless JWT — client discards token)
 */
exports.logout = async (ctx) => {
  ctx.log.info('User logged out', { userId: ctx.user.id });
  // In a stateless JWT system, logout is client-side.
  // When DynamoDB sessions are wired up, we'd revoke the session here.
  return { message: 'Logged out successfully' };
};

// === Helpers ===

function issueTokens(user) {
  const roles = user.roles || [];

  const accessToken = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      username: user.username,
      roles,
      website: user.origin_website || 'mothership',
      type: 'access',
    },
    config.jwt.accessSecret,
    {
      expiresIn: config.jwt.accessExpiresIn,
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
    }
  );

  const refreshToken = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      username: user.username,
      roles,
      website: user.origin_website || 'mothership',
      type: 'refresh',
    },
    config.jwt.refreshSecret,
    {
      expiresIn: config.jwt.refreshExpiresIn,
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
    }
  );

  return {
    accessToken,
    refreshToken,
    accessExpiresIn: config.jwt.accessExpiresIn,
    refreshExpiresIn: config.jwt.refreshExpiresIn,
  };
}

/**
 * Fire-and-forget login attempt recording.
 */
function recordLoginAttempt(userId, email, website, ip, userAgent, success, reason = null) {
  const db = new DatabaseClient({ requestId: 'auth-system' });
  db.query(
    `INSERT INTO login_attempts (user_id, email, website, ip_address, user_agent, success, failure_reason, created_at)
     VALUES ($1, $2, $3, $4::inet, $5, $6, $7, NOW())`,
    [userId, email, website, ip, userAgent, success, reason]
  ).catch(err => {
    logger.error({ err }, 'Failed to record login attempt');
  });
}

/**
 * Fire-and-forget website activity update (upsert).
 */
function updateWebsiteActivity(userId, website) {
  const db = new DatabaseClient({ requestId: 'auth-system' });
  db.query(
    `INSERT INTO user_website_activity (user_id, website, first_login_at, last_login_at, last_visited_at, visit_count, login_count, created_at, updated_at)
     VALUES ($1, $2, NOW(), NOW(), NOW(), 1, 1, NOW(), NOW())
     ON CONFLICT (user_id, website) WHERE deleted_at IS NULL
     DO UPDATE SET last_login_at = NOW(), last_visited_at = NOW(), login_count = user_website_activity.login_count + 1, updated_at = NOW()`,
    [userId, website]
  ).catch(err => {
    logger.error({ err }, 'Failed to update website activity');
  });
}
