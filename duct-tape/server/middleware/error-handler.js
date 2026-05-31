'use strict';

const logger = require('../utils/logger');

/**
 * Centralized error handler.
 * - Catches all unhandled errors
 * - Never leaks stack traces in production
 * - Logs the full error internally
 */
function errorHandler(err, req, res, _next) {
  // CORS errors
  if (err.message && err.message.startsWith('CORS:')) {
    return res.status(403).json({
      success: false,
      error: { message: 'Origin not allowed', statusCode: 403 },
      meta: { timestamp: new Date().toISOString(), requestId: req.requestId },
    });
  }

  // Body parser errors (malformed JSON, size limit)
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: { message: 'Malformed JSON in request body', statusCode: 400 },
      meta: { timestamp: new Date().toISOString(), requestId: req.requestId },
    });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      error: { message: 'Request body too large', statusCode: 413 },
      meta: { timestamp: new Date().toISOString(), requestId: req.requestId },
    });
  }

  // Known application errors with status code
  const statusCode = err.statusCode || err.status || 500;

  logger.error({
    err,
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    userId: req.user?.id,
  }, 'Unhandled error');

  const response = {
    success: false,
    error: {
      message: statusCode >= 500 ? 'Internal server error' : err.message,
      statusCode,
    },
    meta: { timestamp: new Date().toISOString(), requestId: req.requestId },
  };

  // Only show details in development
  if (process.env.NODE_ENV === 'development' && statusCode >= 500) {
    response.error.stack = err.stack;
  }

  res.status(statusCode).json(response);
}

module.exports = errorHandler;
