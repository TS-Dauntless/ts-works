'use strict';

const { Router } = require('express');
const authMiddleware = require('../middleware/auth');
const rateLimiter = require('../middleware/rate-limiter');
const validate = require('../middleware/validate');
const auditMiddleware = require('../middleware/audit');
const { DatabaseClient } = require('../utils/db');
const response = require('../utils/response');
const logger = require('../utils/logger');
const { createScopedLogger } = require('../utils/logger');

/**
 * Builds Express routers from loaded manifests.
 * Each manifest's routes get the full security middleware stack.
 */
function buildRouter(manifest) {
  const router = Router();
  const { _type, _sourceName, routes, enabled } = manifest;

  if (!enabled) {
    logger.info({ name: manifest.name, type: _type }, 'Manifest disabled — skipping');
    return null;
  }

  for (const route of routes) {
    const method = route.method.toLowerCase();
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) {
      logger.warn({ method, path: route.path, manifest: manifest.name }, 'Invalid HTTP method — skipping route');
      continue;
    }

    const middlewareStack = buildMiddlewareStack(route, _type);
    const wrappedHandler = wrapHandler(route.handler, manifest);

    router[method](route.path, ...middlewareStack, wrappedHandler);

    logger.debug({
      method: method.toUpperCase(),
      path: route.path,
      auth: route.auth || 'authenticated',
      rateLimit: route.rateLimit || 'general',
      source: `${_type}:${_sourceName}`,
    }, 'Route registered');
  }

  return router;
}

/**
 * Build the middleware stack for a route based on its config.
 */
function buildMiddlewareStack(route, type) {
  const stack = [];

  // Rate limiter — lab-rats default to 'lab' tier
  const tier = route.rateLimit || (type === 'lab' ? 'lab' : 'general');
  stack.push(rateLimiter(tier));

  // Auth
  const authLevel = route.auth || 'authenticated';
  stack.push(authMiddleware(authLevel));

  // Request validation
  if (route.request) {
    stack.push(validate(route.request));
  }

  // Audit (mutating routes)
  stack.push(auditMiddleware());

  return stack;
}

/**
 * Wrap a handler function to:
 * 1. Provide a clean context object (not raw req/res)
 * 2. Catch errors automatically
 * 3. Format response in standard envelope
 */
function wrapHandler(handler, manifest) {
  return async (req, res, next) => {
    // Determine the source label for logging
    const source = `${manifest._type}:${manifest._sourceName}`;

    // Build the clean context object that handlers receive
    const ctx = {
      params: req.params,
      query: req.query,
      body: req.body,
      user: req.user || null,
      headers: req.headers,
      ip: req.ip || req.socket.remoteAddress,
      website: req.user?.website || 'mothership',
      requestId: req.requestId,
      db: new DatabaseClient({
        userId: req.user?.id,
        requestId: req.requestId,
        ip: req.ip,
      }),
      log: createScopedLogger(source, {
        ip: req.ip || req.socket.remoteAddress,
        method: req.method,
        endpoint: req.path,
        requestId: req.requestId,
      }),
    };

    try {
      const result = await handler(ctx);

      // If handler returns null/undefined, assume 204 No Content
      if (result === null || result === undefined) {
        return res.status(204).end();
      }

      // If handler returns a raw response config
      if (result._raw) {
        return res.status(result.statusCode || 200).json(result.body);
      }

      // Standard envelope
      const statusCode = result._statusCode || 200;
      delete result._statusCode;

      res.status(statusCode).json(response.success(result, { requestId: req.requestId }));
    } catch (err) {
      // Known application errors
      if (err.statusCode) {
        return res.status(err.statusCode).json(
          response.error(err.message, err.statusCode)
        );
      }

      // Unknown errors — log and send generic message
      logger.error({
        err,
        manifest: manifest.name,
        route: req.path,
        requestId: req.requestId,
      }, 'Handler error');

      next(err);
    }
  };
}

/**
 * Compute the base path prefix for a manifest.
 */
function getBasePrefix(manifest) {
  switch (manifest._type) {
    case 'mothership':
      return '/api/mothership';
    case 'ship':
      return `/api/${manifest._sourceName}`;
    case 'lab':
      return `/lab/${manifest._sourceName}`;
    default:
      return `/api/${manifest._sourceName}`;
  }
}

module.exports = { buildRouter, getBasePrefix };
