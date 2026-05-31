'use strict';

/**
 * Comments handlers for Organized Chaos.
 */

exports.listByTask = async (ctx) => {
  const result = await ctx.db.query(
    `SELECT c.*, u.username AS author_username, up.display_name AS author_display_name, up.avatar_url AS author_avatar
     FROM oc_comments c
     JOIN users u ON u.id = c.author_id
     LEFT JOIN user_profiles up ON up.user_id = c.author_id AND up.deleted_at IS NULL
     JOIN oc_tasks t ON t.id = c.task_id
     JOIN oc_projects p ON p.id = t.project_id AND p.owner_id = $2
     WHERE c.task_id = $1 AND c.deleted_at IS NULL
     ORDER BY c.created_at ASC`,
    [ctx.params.id, ctx.user.id]
  );

  return { comments: result.rows };
};

exports.create = async (ctx) => {
  const { task_id, body } = ctx.body;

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
    `INSERT INTO oc_comments (task_id, author_id, body)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [task_id, ctx.user.id, body]
  );

  return { _statusCode: 201, comment: result.rows[0] };
};

exports.update = async (ctx) => {
  const { body } = ctx.body;

  const result = await ctx.db.query(
    `UPDATE oc_comments SET body = $3
     WHERE id = $1 AND author_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [ctx.params.id, ctx.user.id, body]
  );

  if (!result.rows.length) {
    const err = new Error('Comment not found');
    err.statusCode = 404;
    throw err;
  }

  return { comment: result.rows[0] };
};

exports.remove = async (ctx) => {
  const result = await ctx.db.query(
    `UPDATE oc_comments SET deleted_at = NOW()
     WHERE id = $1 AND author_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Comment not found');
    err.statusCode = 404;
    throw err;
  }

  return { deleted: true };
};
