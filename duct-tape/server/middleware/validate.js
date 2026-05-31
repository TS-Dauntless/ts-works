'use strict';

const { ZodError } = require('zod');

/**
 * Request validation middleware using Zod schemas.
 * Validates body, params, and query based on the route manifest schema.
 * 
 * @param {object} schema - { body?: ZodSchema, params?: ZodSchema, query?: ZodSchema }
 */
function validate(schema = {}) {
  return (req, res, next) => {
    const errors = [];

    if (schema.body) {
      const result = schema.body.safeParse(req.body);
      if (!result.success) {
        errors.push(...formatErrors(result.error, 'body'));
      } else {
        req.body = result.data; // Use validated + transformed data
      }
    }

    if (schema.params) {
      const result = schema.params.safeParse(req.params);
      if (!result.success) {
        errors.push(...formatErrors(result.error, 'params'));
      } else {
        req.params = result.data;
      }
    }

    if (schema.query) {
      const result = schema.query.safeParse(req.query);
      if (!result.success) {
        errors.push(...formatErrors(result.error, 'query'));
      } else {
        req.query = result.data;
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation failed',
          statusCode: 400,
          fields: errors,
        },
        meta: { timestamp: new Date().toISOString() },
      });
    }

    next();
  };
}

function formatErrors(zodError, location) {
  return zodError.errors.map(err => ({
    location,
    path: err.path.join('.'),
    message: err.message,
    code: err.code,
  }));
}

module.exports = validate;
