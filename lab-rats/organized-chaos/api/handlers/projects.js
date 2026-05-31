'use strict';

/**
 * Projects handlers for Organized Chaos.
 */

exports.list = async (ctx) => {
  const { status, priority, sort = 'updated_at', order = 'desc' } = ctx.query;

  const allowedSorts = ['title', 'status', 'priority', 'due_date', 'created_at', 'updated_at'];
  const sortCol = allowedSorts.includes(sort) ? sort : 'updated_at';
  const sortDir = order === 'asc' ? 'ASC' : 'DESC';

  let query = `
    SELECT p.*,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS task_count,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'done') AS done_count
    FROM oc_projects p
    WHERE p.owner_id = $1 AND p.deleted_at IS NULL
  `;
  const params = [ctx.user.id];
  let paramIdx = 2;

  if (status) {
    query += ` AND p.status = $${paramIdx++}`;
    params.push(status);
  }
  if (priority) {
    query += ` AND p.priority = $${paramIdx++}`;
    params.push(priority);
  }

  query += ` ORDER BY p.${sortCol} ${sortDir}`;

  const result = await ctx.db.query(query, params);
  return { projects: result.rows };
};

exports.create = async (ctx) => {
  const { title, description, status, priority, start_date, due_date } = ctx.body;

  const result = await ctx.db.query(
    `INSERT INTO oc_projects (owner_id, title, description, status, priority, start_date, due_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [ctx.user.id, title, description || null, status || 'planning', priority || 'medium', start_date || null, due_date || null]
  );

  ctx.log.info('Project created', { projectId: result.rows[0].id });
  return { _statusCode: 201, project: result.rows[0] };
};

exports.get = async (ctx) => {
  const result = await ctx.db.query(
    `SELECT p.*,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS task_count,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'done') AS done_count,
      (SELECT COUNT(*) FROM oc_milestones m WHERE m.project_id = p.id AND m.deleted_at IS NULL) AS milestone_count
    FROM oc_projects p
    WHERE p.id = $1 AND p.owner_id = $2 AND p.deleted_at IS NULL`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }

  return { project: result.rows[0] };
};

exports.update = async (ctx) => {
  const { title, description, status, priority, start_date, due_date } = ctx.body;

  const result = await ctx.db.query(
    `UPDATE oc_projects
     SET title = COALESCE($3, title),
         description = COALESCE($4, description),
         status = COALESCE($5, status),
         priority = COALESCE($6, priority),
         start_date = COALESCE($7, start_date),
         due_date = COALESCE($8, due_date)
     WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [ctx.params.id, ctx.user.id, title, description, status, priority, start_date, due_date]
  );

  if (!result.rows.length) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }

  return { project: result.rows[0] };
};

exports.remove = async (ctx) => {
  const result = await ctx.db.query(
    `UPDATE oc_projects SET deleted_at = NOW()
     WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }

  return { deleted: true };
};
