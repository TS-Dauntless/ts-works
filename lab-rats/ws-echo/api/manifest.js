'use strict';

const handlers = require('./ws-handlers');

/**
 * Lab-rat experiment for testing WebSocket channels.
 * Provides a public echo channel, an authenticated channel, and an admin channel.
 */
module.exports = {
  name: 'ws-echo',
  version: '0.1.0',
  enabled: true,

  routes: [
    {
      method: 'GET',
      path: '/info',
      auth: 'public',
      rateLimit: 'lab',
      handler: (ctx) => ctx.res.json({ name: 'ws-echo', channels: 3 }),
    },
  ],

  channels: [
    {
      path: '/echo',
      auth: 'public',
      rateLimit: 'lab',
      handler: handlers.echo,
    },
    {
      path: '/private',
      auth: 'authenticated',
      rateLimit: 'lab',
      handler: handlers.private,
    },
    {
      path: '/admin',
      auth: 'admin',
      rateLimit: 'lab',
      handler: handlers.admin,
    },
    {
      path: '/rooms',
      auth: 'public',
      rateLimit: 'lab',
      handler: handlers.rooms,
    },
  ],
};
