'use strict';

/**
 * Milestones handlers for Organized Chaos.
 */

exports.listByProject = async (ctx) => {
  const result = await ctx.db.query(
    `SELECT m.*,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.milestone_id = m.id AND t.deleted_at IS NULL) AS task_count,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.milestone_id = m.id AND t.deleted_at IS NULL AND t.status = 'done') AS done_count
    FROM oc_milestones m
    JOIN oc_projects p ON p.id = m.project_id AND p.owner_id = $1
    WHERE m.project_id = $2 AND m.deleted_at IS NULL
    ORDER BY m.sort_order ASC, m.due_date ASC NULLS LAST`,
    [ctx.user.id, ctx.params.id]
  );

  return { milestones: result.rows };
};

exports.create = async (ctx) => {
  const { project_id, title, description, due_date } = ctx.body;

  // Verify ownership
  const check = await ctx.db.query(
    'SELECT id FROM oc_projects WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL',
    [project_id, ctx.user.id]
  );
  if (!check.rows.length) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }

  // Next sort order
  const sortResult = await ctx.db.query(
    'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_sort FROM oc_milestones WHERE project_id = $1 AND deleted_at IS NULL',
    [project_id]
  );

  const result = await ctx.db.query(
    `INSERT INTO oc_milestones (project_id, title, description, due_date, sort_order)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [project_id, title, description || null, due_date || null, sortResult.rows[0].next_sort]
  );

  ctx.log.info('Milestone created', { milestoneId: result.rows[0].id });
  return { _statusCode: 201, milestone: result.rows[0] };
};

exports.update = async (ctx) => {
  const { title, description, due_date, completed_at, sort_order } = ctx.body;

  const result = await ctx.db.query(
    `UPDATE oc_milestones
     SET title = COALESCE($3, title),
         description = COALESCE($4, description),
         due_date = COALESCE($5, due_date),
         completed_at = COALESCE($6, completed_at),
         sort_order = COALESCE($7, sort_order)
     WHERE id = $1 AND deleted_at IS NULL
       AND project_id IN (SELECT id FROM oc_projects WHERE owner_id = $2 AND deleted_at IS NULL)
     RETURNING *`,
    [ctx.params.id, ctx.user.id, title, description, due_date, completed_at, sort_order]
  );

  if (!result.rows.length) {
    const err = new Error('Milestone not found');
    err.statusCode = 404;
    throw err;
  }

  return { milestone: result.rows[0] };
};

exports.remove = async (ctx) => {
  const result = await ctx.db.query(
    `UPDATE oc_milestones SET deleted_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
       AND project_id IN (SELECT id FROM oc_projects WHERE owner_id = $2 AND deleted_at IS NULL)
     RETURNING id`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Milestone not found');
    err.statusCode = 404;
    throw err;
  }

  return { deleted: true };
};
