'use strict';

const { parse: parseUrl } = require('url');
const WebSocket = require('ws');
const logger = require('../utils/logger');
const { createScopedLogger } = require('../utils/logger');
const { authenticateUpgrade } = require('../middleware/ws-auth');
const { DatabaseClient } = require('../utils/db');
const wsManager = require('../utils/ws-manager');
const config = require('../config');

/**
 * Registered channel handlers.
 * Map of fullPath → { manifest, channel, handler }
 */
const channelRegistry = new Map();

/**
 * Build WebSocket channels from a manifest's `channels` array.
 * Registers each channel with its full path for routing.
 */
function buildWsChannels(manifest) {
  const { channels, _type, _sourceName } = manifest;

  if (!channels || !Array.isArray(channels) || channels.length === 0) {
    return;
  }

  if (!manifest.enabled) {
    return;
  }

  for (const channel of channels) {
    if (!channel.path || !channel.handler) {
      logger.warn({ manifest: manifest.name, path: channel.path }, 'Invalid WS channel — missing path or handler');
      continue;
    }

    const prefix = getWsPrefix(manifest);
    const fullPath = normalizePath(`${prefix}${channel.path}`);

    channelRegistry.set(fullPath, {
      manifest,
      channel,
      fullPath,
    });

    logger.debug({
      path: fullPath,
      auth: channel.auth || 'authenticated',
      source: `${_type}:${_sourceName}`,
    }, 'WS channel registered');
  }

  logger.info({
    name: manifest.name,
    type: _type,
    channels: channels.length,
  }, 'WS channels registered');
}

/**
 * Compute the WebSocket URL prefix for a manifest.
 */
function getWsPrefix(manifest) {
  switch (manifest._type) {
    case 'baseline':
      return '/ws/baseline';
    case 'mothership':
      return '/ws/mothership';
    case 'ship':
      return `/ws/${manifest._sourceName}`;
    case 'lab':
      return `/ws/lab/${manifest._sourceName}`;
    default:
      return `/ws/${manifest._sourceName}`;
  }
}

/**
 * Normalize a path (remove double slashes, ensure leading slash).
 */
function normalizePath(p) {
  return '/' + p.split('/').filter(Boolean).join('/');
}

/**
 * Handle an HTTP upgrade request — route to the correct channel.
 * Called from the HTTP server's 'upgrade' event.
 */
function handleUpgrade(req, socket, head) {
  const { pathname, query } = parseUrl(req.url, true);
  const normalizedPath = normalizePath(pathname);

  // Find matching channel
  const registration = channelRegistry.get(normalizedPath);

  if (!registration) {
    logger.debug({ path: normalizedPath }, 'WS upgrade — no matching channel');
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }

  const { manifest, channel } = registration;
  const authLevel = channel.auth || 'authenticated';

  // Authenticate
  const { user, error } = authenticateUpgrade(req, authLevel);
  if (error) {
    logger.debug({ path: normalizedPath, error }, 'WS upgrade — auth failed');
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  // Rate limit check (connection-level, not message-level yet)
  // Message-level rate limiting happens in onMessage

  // Complete the upgrade
  wsManager.wss.handleUpgrade(req, socket, head, (ws) => {
    const connectionId = wsManager.nextConnectionId();
    const source = `${manifest._type}:${manifest._sourceName}`;

    // Register connection
    wsManager.register(connectionId, ws, user, normalizedPath, {
      ip: req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    });

    // Build context for handlers
    const ctx = buildWsContext(connectionId, ws, user, manifest, channel, req);

    // Pong handler for heartbeat
    ws.on('pong', () => {
      ws.isAlive = true;
      const conn = wsManager.get(connectionId);
      if (conn) conn.lastPong = Date.now();
    });

    // Message handler with rate limiting
    const rateLimitWindow = (config.rateLimit.tiers[channel.rateLimit] || config.rateLimit.tiers.general).windowSeconds * 1000;
    const rateLimitMax = (config.rateLimit.tiers[channel.rateLimit] || config.rateLimit.tiers.general).maxRequests;
    let messageTimestamps = [];

    ws.on('message', (raw) => {
      // Rate limit check
      const now = Date.now();
      messageTimestamps = messageTimestamps.filter(ts => now - ts < rateLimitWindow);
      if (messageTimestamps.length >= rateLimitMax) {
        ws.send(JSON.stringify({ type: 'error', payload: { message: 'Rate limit exceeded' } }));
        return;
      }
      messageTimestamps.push(now);

      // Update message count
      const conn = wsManager.get(connectionId);
      if (conn) conn.messageCount++;

      // Parse message
      let message;
      try {
        const str = raw.toString();
        message = JSON.parse(str);
      } catch {
        message = raw.toString();
      }

      // Call handler
      if (channel.handler.onMessage) {
        try {
          channel.handler.onMessage(ctx, message);
        } catch (err) {
          logger.error({ err, connectionId, path: normalizedPath }, 'WS onMessage handler error');
          ws.send(JSON.stringify({ type: 'error', payload: { message: 'Internal error' } }));
        }
      }
    });

    // Close handler
    ws.on('close', (code, reason) => {
      if (channel.handler.onClose) {
        try {
          channel.handler.onClose(ctx, code, reason?.toString());
        } catch (err) {
          logger.error({ err, connectionId }, 'WS onClose handler error');
        }
      }
      wsManager.unregister(connectionId);
      logger.debug({ connectionId, code, source }, 'WS connection closed');
    });

    // Error handler
    ws.on('error', (err) => {
      logger.error({ err, connectionId }, 'WS connection error');
      wsManager.unregister(connectionId);
    });

    // Fire onConnect
    logger.debug({ connectionId, path: normalizedPath, userId: user?.id, source }, 'WS connection established');

    if (channel.handler.onConnect) {
      try {
        channel.handler.onConnect(ctx);
      } catch (err) {
        logger.error({ err, connectionId }, 'WS onConnect handler error');
        ws.close(1011, 'Handler error');
      }
    }
  });
}

/**
 * Build the handler context — mirrors the REST ctx pattern.
 */
function buildWsContext(connectionId, ws, user, manifest, channel, req) {
  const source = `${manifest._type}:${manifest._sourceName}`;

  return {
    connectionId,
    user: user || null,
    ip: req.socket.remoteAddress,
    headers: req.headers,
    params: {}, // Reserved for future path params
    ws: {
      send(data) {
        if (ws.readyState === WebSocket.OPEN) {
          const payload = typeof data === 'string' ? data : JSON.stringify(data);
          ws.send(payload);
        }
      },
      close(code, reason) {
        ws.close(code || 1000, reason);
      },
      get readyState() {
        return ws.readyState;
      },
    },
    room: {
      join(roomName) {
        wsManager.joinRoom(connectionId, roomName);
      },
      leave(roomName) {
        wsManager.leaveRoom(connectionId, roomName);
      },
      broadcast(roomName, data, excludeSelf = true) {
        return wsManager.broadcastToRoom(roomName, data, excludeSelf ? connectionId : null);
      },
      size(roomName) {
        return wsManager.getRoomSize(roomName);
      },
    },
    db: new DatabaseClient({
      userId: user?.id,
      requestId: connectionId,
      ip: req.socket.remoteAddress,
    }),
    log: createScopedLogger(source, {
      connectionId,
      userId: user?.id,
      channel: channel.path,
    }),
  };
}

/**
 * Clear all registered channels (used for hot-reload).
 */
function clearChannels(type) {
  for (const [path, reg] of channelRegistry) {
    if (!type || reg.manifest._type === type) {
      channelRegistry.delete(path);
    }
  }
}

/**
 * Get registered channel count.
 */
function getChannelCount() {
  return channelRegistry.size;
}

module.exports = {
  buildWsChannels,
  handleUpgrade,
  clearChannels,
  getChannelCount,
  getWsPrefix,
};
