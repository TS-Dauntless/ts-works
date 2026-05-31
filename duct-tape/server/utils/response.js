'use strict';

const { v4: uuidv4 } = require('uuid');

/**
 * Standard API response envelope.
 * Used by all routes — mothership, ships, and lab-rats.
 */
function success(data, meta = {}) {
  return {
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      ...meta,
    },
  };
}

function error(message, statusCode = 500, details = null) {
  const response = {
    success: false,
    error: {
      message,
      statusCode,
    },
    meta: {
      timestamp: new Date().toISOString(),
    },
  };
  if (details && process.env.NODE_ENV === 'development') {
    response.error.details = details;
  }
  return response;
}

function paginated(data, { page, limit, total }) {
  return {
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  };
}

/**
 * Generates a request ID for tracing.
 */
function requestId() {
  return uuidv4();
}

module.exports = { success, error, paginated, requestId };
