'use strict';

const config = require('./config');
const logger = require('./utils/logger');
const createApp = require('./app');
const { shutdown: dbShutdown } = require('./utils/db');
const wsManager = require('./utils/ws-manager');
const { handleUpgrade } = require('./loader/ws-builder');

/**
 * Server entry point.
 * Creates the Express app, starts listening, handles graceful shutdown.
 * Attaches WebSocket upgrade handling to the HTTP server.
 */
async function main() {
  const app = createApp();

  const server = app.listen(config.server.port, config.server.host, () => {
    logger.info({
      port: config.server.port,
      host: config.server.host,
      env: config.env,
    }, `🚀 ts-works API server running`);
  });

  // Initialize WebSocket manager on the HTTP server
  wsManager.init(server);

  // Route WebSocket upgrade requests
  server.on('upgrade', (req, socket, head) => {
    handleUpgrade(req, socket, head);
  });

  logger.info('WebSocket upgrade handler attached');

  // Graceful shutdown
  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutdown signal received');

    // Close WebSocket connections first
    wsManager.shutdown();

    server.close(async () => {
      logger.info('HTTP server closed');
      await dbShutdown();
      process.exit(0);
    });

    // Force exit after 10s if graceful shutdown stalls
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Unhandled errors
  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled rejection');
  });

  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception — shutting down');
    shutdown('uncaughtException');
  });
}

main().catch(err => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
