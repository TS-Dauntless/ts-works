'use strict';

/**
 * Lab-rat example handlers.
 * 
 * Handlers receive a clean context (ctx) — never raw Express req/res.
 * Return a plain object → the server wraps it in the standard envelope.
 */

exports.ping = async (ctx) => {
  return { pong: true, timestamp: Date.now() };
};

exports.echo = async (ctx) => {
  ctx.log.info('Echo endpoint called', { messageLength: ctx.body.message.length });
  return {
    echoed: ctx.body.message,
    length: ctx.body.message.length,
    ip: ctx.ip,
  };
};

exports.dbTest = async (ctx) => {
  const result = await ctx.db.query(
    'SELECT COUNT(*) as user_count FROM users WHERE deleted_at IS NULL'
  );
  return {
    userCount: parseInt(result.rows[0].user_count),
    queriedBy: ctx.user.username,
  };
};
