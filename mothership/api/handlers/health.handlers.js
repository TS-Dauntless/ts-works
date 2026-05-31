'use strict';

/**
 * Mothership health/basic handlers.
 */

exports.status = async (ctx) => {
  const result = await ctx.db.query('SELECT NOW() as time, current_database() as db');
  return {
    service: 'mothership',
    database: result.rows[0].db,
    serverTime: result.rows[0].time,
  };
};

exports.me = async (ctx) => {
  const result = await ctx.db.query(
    'SELECT id, email, username, status, origin_website, created_at FROM users WHERE id = $1 AND deleted_at IS NULL',
    [ctx.user.id]
  );

  if (result.rows.length === 0) {
    const err = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  return { user: result.rows[0] };
};
