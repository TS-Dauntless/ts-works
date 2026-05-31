'use strict';

const schemas = require('./schemas');
const auth = require('./auth.handlers');
const users = require('./users.handlers');

/**
 * Baseline manifest — core auth and user management routes.
 * These are infrastructure routes that all websites share.
 * Mounted at /api/baseline by the server.
 */
module.exports = {
  name: 'baseline',
  version: '1.0.0',
  enabled: true,

  routes: [
    // === Auth ===
    {
      method: 'POST',
      path: '/auth/signup',
      auth: 'public',
      rateLimit: 'auth',
      request: { body: schemas.signup },
      handler: auth.signup,
    },
    {
      method: 'POST',
      path: '/auth/login',
      auth: 'public',
      rateLimit: 'auth',
      request: { body: schemas.login },
      handler: auth.login,
    },
    {
      method: 'POST',
      path: '/auth/refresh',
      auth: 'public',
      rateLimit: 'general',
      request: { body: schemas.refresh },
      handler: auth.refresh,
    },
    {
      method: 'POST',
      path: '/auth/logout',
      auth: 'authenticated',
      rateLimit: 'general',
      handler: auth.logout,
    },

    // === Users ===
    {
      method: 'GET',
      path: '/users/me',
      auth: 'authenticated',
      rateLimit: 'general',
      handler: users.me,
    },
    {
      method: 'PATCH',
      path: '/users/me',
      auth: 'authenticated',
      rateLimit: 'general',
      request: { body: schemas.updateProfile },
      handler: users.updateMe,
    },
    {
      method: 'GET',
      path: '/users/:id',
      auth: 'admin',
      rateLimit: 'general',
      request: { params: schemas.getUserParams },
      handler: users.getUser,
    },
  ],
};
