'use strict';

const { z } = require('zod');
const handlers = require('./handlers');

/**
 * Lab-rat experiment manifest example.
 * 
 * This demonstrates how a lab-rat declares routes.
 * The core server handles all security, validation, and response formatting.
 */
module.exports = {
  name: 'experiment-echo',
  version: '0.1.0',
  enabled: true,

  routes: [
    {
      method: 'GET',
      path: '/ping',
      auth: 'public',
      rateLimit: 'lab',
      handler: handlers.ping,
    },
    {
      method: 'POST',
      path: '/echo',
      auth: 'public',
      rateLimit: 'lab',
      request: {
        body: z.object({
          message: z.string().min(1).max(1000),
        }),
      },
      handler: handlers.echo,
    },
    {
      method: 'GET',
      path: '/db-test',
      auth: 'authenticated',
      rateLimit: 'lab',
      handler: handlers.dbTest,
    },
  ],
};
