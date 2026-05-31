'use strict';

const express = require('express');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const config = require('./config');
const logger = require('./utils/logger');
const { logRequest } = require('./utils/logger');
const { requestId } = require('./utils/response');
const helmetMiddleware = require('./middleware/helmet');
const corsMiddleware = require('./middleware/cors');
const errorHandler = require('./middleware/error-handler');
const { discoverManifests, watchLabManifests } = require('./loader/manifest-loader');
const { buildRouter, getBasePrefix } = require('./loader/route-builder');
const { buildWsChannels, clearChannels } = require('./loader/ws-builder');

/**
 * Create and configure the Express application.
 * This is the core — all manifests get mounted here.
 */
function createApp() {
  const app = express();

  // Trust proxy (if behind load balancer/nginx)
  if (config.server.trustProxy) {
    app.set('trust proxy', 1);
  }

  // === Global Middleware (applied to ALL requests) ===

  // Request ID injection
  app.use((req, res, next) => {
    req.requestId = req.headers['x-request-id'] || requestId();
    res.setHeader('X-Request-ID', req.requestId);
    next();
  });

  // Security headers
  app.use(helmetMiddleware());

  // CORS
  app.use(corsMiddleware());

  // Compression
  app.use(compression());

  // Body parsing with size limits
  app.use(express.json({ limit: config.bodyLimit.json }));
  app.use(express.urlencoded({ extended: false, limit: config.bodyLimit.urlencoded }));

  // Cookies
  app.use(cookieParser(config.cookie.secret));

  // Request logging — baseline log for every request
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      // Use originalUrl which preserves the full path including mount prefix
      const fullPath = req.originalUrl || req.path;

      // Determine source from full path
      let source = 'baseline';
      if (fullPath.startsWith('/api/baseline')) source = 'baseline';
      else if (fullPath.startsWith('/api/mothership')) source = 'mothership';
      else if (fullPath.startsWith('/lab/')) {
        const parts = fullPath.split('/');
        source = `lab:${parts[2] || 'unknown'}`;
      } else if (fullPath.startsWith('/api/')) {
        const parts = fullPath.split('/');
        source = `ship:${parts[2] || 'unknown'}`;
      }

      logRequest({
        method: req.method,
        path: fullPath,
        status: res.statusCode,
        duration: Date.now() - start,
        ip: req.ip || req.socket.remoteAddress,
        source,
        requestId: req.requestId,
      });
    });
    next();
  });

  // === Health Check (no auth, no rate limit) ===
  app.get('/health', (req, res) => {
    const wsManager = require('./utils/ws-manager');
    const { getChannelCount } = require('./loader/ws-builder');
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      ws: { ...wsManager.stats(), channels: getChannelCount() },
    });
  });

  // === Baseline Routes (core auth + user management) ===
  mountBaseline(app);

  // === Mount Manifests ===
  mountManifests(app);

  // === 404 Handler ===
  app.use((req, res) => {
    res.status(404).json({
      success: false,
      error: { message: 'Endpoint not found', statusCode: 404 },
      meta: { timestamp: new Date().toISOString(), requestId: req.requestId },
    });
  });

  // === Error Handler (must be last) ===
  app.use(errorHandler);

  return app;
}

/**
 * Mount baseline routes (auth + user management).
 * These are core infrastructure shared across all websites.
 */
function mountBaseline(app) {
  const baselineManifest = require('./baseline/manifest');
  const manifest = {
    ...baselineManifest,
    _type: 'baseline',
    _sourceName: 'baseline',
    _filePath: require.resolve('./baseline/manifest'),
    _version: baselineManifest.version,
    enabled: baselineManifest.enabled !== false,
  };

  const router = buildRouter(manifest);
  if (router) {
    app.use('/api/baseline', router);
    logger.info({
      name: manifest.name,
      prefix: '/api/baseline',
      routes: manifest.routes.length,
      version: manifest._version,
    }, 'Baseline mounted');
  }

  // Register WebSocket channels (if any)
  buildWsChannels(manifest);
}

/**
 * Discover and mount all manifests (mothership, ships, lab-rats).
 */
function mountManifests(app) {
  const rootDir = config.paths.root;
  const manifests = discoverManifests(rootDir);

  logger.info({ count: manifests.length }, 'Manifests discovered');

  for (const manifest of manifests) {
    const router = buildRouter(manifest);
    if (!router) continue;

    const prefix = getBasePrefix(manifest);
    app.use(prefix, router);

    logger.info({
      name: manifest.name,
      type: manifest._type,
      prefix,
      routes: manifest.routes.length,
      version: manifest._version,
    }, 'Manifest mounted');

    // Register WebSocket channels (if any)
    buildWsChannels(manifest);
  }

  // In development, watch lab-rats for hot-reload
  if (config.isDev) {
    setupHotReload(app, rootDir);
  }
}

/**
 * Hot-reload for lab-rat manifests in development.
 * On change, removes old routes and mounts fresh ones.
 */
function setupHotReload(app, rootDir) {
  watchLabManifests(rootDir, () => {
    // Remove existing lab routes from the app stack
    app._router.stack = app._router.stack.filter(layer => {
      if (layer.regexp && layer.regexp.source.includes('lab')) {
        return false;
      }
      return true;
    });

    // Clear lab WS channels and re-register
    clearChannels('lab');

    // Re-discover and mount lab manifests only
    const manifests = discoverManifests(rootDir).filter(m => m._type === 'lab');
    for (const manifest of manifests) {
      const router = buildRouter(manifest);
      if (!router) continue;
      const prefix = getBasePrefix(manifest);

      // Insert before 404 handler (second to last in stack)
      const stack = app._router.stack;
      const insertIdx = Math.max(0, stack.length - 2);
      app.use(prefix, router);
      // Move the newly added layer to before 404
      const newLayer = stack.pop();
      stack.splice(insertIdx, 0, newLayer);

      // Re-register WS channels
      buildWsChannels(manifest);

      logger.info({ name: manifest.name, prefix }, '🔄 Lab manifest reloaded');
    }
  });
}

module.exports = createApp;
