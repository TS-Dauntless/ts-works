'use strict';

const { z } = require('zod');
const handlers = require('./handlers/health.handlers');

module.exports = {
  name: 'mothership',
  version: '1.0.0',
  enabled: true,

  routes: [
    {
      method: 'GET',
      path: '/status',
      auth: 'public',
      rateLimit: 'general',
      handler: handlers.status,
    },
    {
      method: 'GET',
      path: '/me',
      auth: 'authenticated',
      rateLimit: 'general',
      handler: handlers.me,
    },
  ],
};
