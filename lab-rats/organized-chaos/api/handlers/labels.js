'use strict';

/**
 * Labels handlers for Organized Chaos.
 */

exports.list = async (ctx) => {
  const result = await ctx.db.query(
    `SELECT * FROM oc_labels WHERE owner_id = $1 AND deleted_at IS NULL ORDER BY name ASC`,
    [ctx.user.id]
  );

  return { labels: result.rows };
};

exports.create = async (ctx) => {
  const { name, color } = ctx.body;

  const result = await ctx.db.query(
    `INSERT INTO oc_labels (owner_id, name, color) VALUES ($1, $2, $3) RETURNING *`,
    [ctx.user.id, name, color || '#6366f1']
  );

  return { _statusCode: 201, label: result.rows[0] };
};

exports.update = async (ctx) => {
  const { name, color } = ctx.body;

  const result = await ctx.db.query(
    `UPDATE oc_labels
     SET name = COALESCE($3, name), color = COALESCE($4, color)
     WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [ctx.params.id, ctx.user.id, name, color]
  );

  if (!result.rows.length) {
    const err = new Error('Label not found');
    err.statusCode = 404;
    throw err;
  }

  return { label: result.rows[0] };
};

exports.remove = async (ctx) => {
  const result = await ctx.db.query(
    `UPDATE oc_labels SET deleted_at = NOW()
     WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Label not found');
    err.statusCode = 404;
    throw err;
  }

  return { deleted: true };
};

exports.addToTask = async (ctx) => {
  const { task_id, label_id } = ctx.body;

  // Verify ownership of both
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

  await ctx.db.query(
    `INSERT INTO oc_task_labels (task_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [task_id, label_id]
  );

  return { _statusCode: 201, attached: true };
};

exports.removeFromTask = async (ctx) => {
  await ctx.db.query(
    `DELETE FROM oc_task_labels WHERE task_id = $1 AND label_id = $2`,
    [ctx.params.taskId, ctx.params.labelId]
  );

  return { detached: true };
};
