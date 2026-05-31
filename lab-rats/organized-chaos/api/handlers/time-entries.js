'use strict';

/**
 * Time entries handlers for Organized Chaos.
 */

exports.listByProject = async (ctx) => {
  const { start_date, end_date } = ctx.query;

  let query = `
    SELECT te.*, t.title AS task_title, u.username
    FROM oc_time_entries te
    JOIN oc_tasks t ON t.id = te.task_id
    JOIN oc_projects p ON p.id = t.project_id AND p.owner_id = $1
    JOIN users u ON u.id = te.user_id
    WHERE t.project_id = $2 AND te.deleted_at IS NULL
  `;
  const params = [ctx.user.id, ctx.params.id];
  let paramIdx = 3;

  if (start_date) {
    query += ` AND te.logged_date >= $${paramIdx++}`;
    params.push(start_date);
  }
  if (end_date) {
    query += ` AND te.logged_date <= $${paramIdx++}`;
    params.push(end_date);
  }

  query += ` ORDER BY te.logged_date DESC, te.created_at DESC`;

  const result = await ctx.db.query(query, params);

  // Calculate totals
  const total_minutes = result.rows.reduce((sum, r) => sum + r.duration_minutes, 0);

  return { time_entries: result.rows, total_minutes };
};

exports.create = async (ctx) => {
  const { task_id, duration_minutes, description, logged_date } = ctx.body;

  // Verify task belongs to user's project
  const check = await ctx.db.query(
    `SELECT t.id FROM oc_tasks t
     JOIN oc_projects p ON p.id = t.project_id AND p.owner_id = $2
     WHERE t.id = $1 AND t.deleted_at IS NULL`,
    [task_id, ctx.user.id]
  );
  if (!check.rows.length) {
    const err = new Error('Task not found');
    err.statusCode = 404;
    throw err;
  }

  const result = await ctx.db.query(
    `INSERT INTO oc_time_entries (task_id, user_id, duration_minutes, description, logged_date)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [task_id, ctx.user.id, duration_minutes, description || null, logged_date || new Date().toISOString().split('T')[0]]
  );

  return { _statusCode: 201, time_entry: result.rows[0] };
};

exports.remove = async (ctx) => {
  const result = await ctx.db.query(
    `UPDATE oc_time_entries SET deleted_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Time entry not found');
    err.statusCode = 404;
    throw err;
  }

  return { deleted: true };
};
