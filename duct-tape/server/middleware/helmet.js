'use strict';

const helmet = require('helmet');

/**
 * Security headers via Helmet.
 * - Strict-Transport-Security
 * - X-Content-Type-Options
 * - X-Frame-Options
 * - Content-Security-Policy
 * - X-XSS-Protection (disabled — CSP is better)
 * - Referrer-Policy
 */
function helmetMiddleware() {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: true,
    crossOriginOpenerPolicy: true,
    crossOriginResourcePolicy: { policy: 'same-origin' },
    hsts: {
      maxAge: 31536000, // 1 year
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    xContentTypeOptions: true,    // nosniff
    xFrameOptions: { action: 'deny' },
  });
}

module.exports = helmetMiddleware;
