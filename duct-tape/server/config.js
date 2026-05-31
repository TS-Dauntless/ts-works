'use strict';

const env = process.env.NODE_ENV || 'development';

const config = {
  env,
  isDev: env === 'development',
  isProd: env === 'production',

  server: {
    port: parseInt(process.env.PORT || '3000'),
    host: process.env.HOST || '0.0.0.0',
    trustProxy: process.env.TRUST_PROXY === 'true',
  },

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'ts_works',
    user: process.env.DB_USER || 'ts_works_admin',
    password: process.env.DB_PASSWORD || 'ts_works_secure_pwd_2026',
    max: parseInt(process.env.DB_POOL_MAX || '20'),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-prod',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-prod',
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES || '30d',
    issuer: 'ts-works',
    audience: 'ts-works-api',
  },

  cookie: {
    secret: process.env.COOKIE_SECRET || 'dev-cookie-secret-change-in-prod',
    name: 'ts_session',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    secure: env === 'production',
    httpOnly: true,
    sameSite: 'strict',
  },

  cors: {
    origins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173').split(','),
  },

  rateLimit: {
    tiers: {
      general: { windowSeconds: 60, maxRequests: 120 },
      auth: { windowSeconds: 60, maxRequests: 10 },
      password_reset: { windowSeconds: 3600, maxRequests: 5 },
      email_verification: { windowSeconds: 3600, maxRequests: 5 },
      file_upload: { windowSeconds: 60, maxRequests: 20 },
      lab: { windowSeconds: 60, maxRequests: 60 },
    },
  },

  bodyLimit: {
    json: process.env.BODY_LIMIT_JSON || '100kb',
    urlencoded: process.env.BODY_LIMIT_URLENCODED || '100kb',
  },

  paths: {
    root: require('path').resolve(__dirname, '..', '..'),
  },
};

// Validation: refuse to start production with default secrets
if (config.isProd) {
  const issues = [];
  if (config.jwt.accessSecret.startsWith('dev-')) issues.push('JWT_ACCESS_SECRET');
  if (config.jwt.refreshSecret.startsWith('dev-')) issues.push('JWT_REFRESH_SECRET');
  if (config.cookie.secret.startsWith('dev-')) issues.push('COOKIE_SECRET');
  if (issues.length > 0) {
    throw new Error(`Production requires secure values for: ${issues.join(', ')}`);
  }
}

module.exports = config;
