'use strict';

/**
 * Tasks handlers for Organized Chaos.
 */

exports.listByProject = async (ctx) => {
  const { status, priority, milestone_id, assigned_to } = ctx.query;

  let query = `
    SELECT t.*,
      (SELECT COUNT(*) FROM oc_tasks st WHERE st.parent_task_id = t.id AND st.deleted_at IS NULL) AS subtask_count,
      (SELECT COUNT(*) FROM oc_comments c WHERE c.task_id = t.id AND c.deleted_at IS NULL) AS comment_count,
      COALESCE(
        (SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'color', l.color))
         FROM oc_task_labels tl JOIN oc_labels l ON l.id = tl.label_id
         WHERE tl.task_id = t.id AND l.deleted_at IS NULL),
        '[]'
      ) AS labels
    FROM oc_tasks t
    JOIN oc_projects p ON p.id = t.project_id AND p.owner_id = $1
    WHERE t.project_id = $2 AND t.deleted_at IS NULL
  `;
  const params = [ctx.user.id, ctx.params.id];
  let paramIdx = 3;

  if (status) {
    query += ` AND t.status = $${paramIdx++}`;
    params.push(status);
  }
  if (priority) {
    query += ` AND t.priority = $${paramIdx++}`;
    params.push(priority);
  }
  if (milestone_id) {
    query += ` AND t.milestone_id = $${paramIdx++}`;
    params.push(milestone_id);
  }
  if (assigned_to) {
    query += ` AND t.assigned_to = $${paramIdx++}`;
    params.push(assigned_to);
  }

  query += ` ORDER BY t.status, t.position ASC, t.created_at DESC`;

  const result = await ctx.db.query(query, params);
  return { tasks: result.rows };
};

exports.create = async (ctx) => {
  const { project_id, milestone_id, parent_task_id, title, description, status, priority, assigned_to, due_date, estimated_minutes } = ctx.body;

  // Verify project ownership
  const projectCheck = await ctx.db.query(
    'SELECT id FROM oc_projects WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL',
    [project_id, ctx.user.id]
  );
  if (!projectCheck.rows.length) {
    const err = new Error('Project not found');
    err.statusCode = 404;
    throw err;
  }

  // Get next position for the status column
  const posResult = await ctx.db.query(
    'SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM oc_tasks WHERE project_id = $1 AND status = $2 AND deleted_at IS NULL',
    [project_id, status || 'backlog']
  );

  const result = await ctx.db.query(
    `INSERT INTO oc_tasks (project_id, milestone_id, parent_task_id, title, description, status, priority, assigned_to, due_date, estimated_minutes, position)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [project_id, milestone_id || null, parent_task_id || null, title, description || null, status || 'backlog', priority || 'medium', assigned_to || null, due_date || null, estimated_minutes || null, posResult.rows[0].next_pos]
  );

  ctx.log.info('Task created', { taskId: result.rows[0].id, projectId: project_id });
  return { _statusCode: 201, task: result.rows[0] };
};

exports.get = async (ctx) => {
  const result = await ctx.db.query(
    `SELECT t.*,
      (SELECT json_agg(json_build_object('id', st.id, 'title', st.title, 'status', st.status))
       FROM oc_tasks st WHERE st.parent_task_id = t.id AND st.deleted_at IS NULL) AS subtasks,
      COALESCE(
        (SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'color', l.color))
         FROM oc_task_labels tl JOIN oc_labels l ON l.id = tl.label_id
         WHERE tl.task_id = t.id AND l.deleted_at IS NULL),
        '[]'
      ) AS labels,
      (SELECT COALESCE(SUM(te.duration_minutes), 0)
       FROM oc_time_entries te WHERE te.task_id = t.id AND te.deleted_at IS NULL) AS total_time_minutes
    FROM oc_tasks t
    JOIN oc_projects p ON p.id = t.project_id AND p.owner_id = $2
    WHERE t.id = $1 AND t.deleted_at IS NULL`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Task not found');
    err.statusCode = 404;
    throw err;
  }

  return { task: result.rows[0] };
};

exports.update = async (ctx) => {
  const { title, description, status, priority, assigned_to, milestone_id, due_date, estimated_minutes, position } = ctx.body;

  // Build dynamic SET clause
  const sets = [];
  const params = [ctx.params.id, ctx.user.id];
  let paramIdx = 3;

  if (title !== undefined) { sets.push(`title = $${paramIdx++}`); params.push(title); }
  if (description !== undefined) { sets.push(`description = $${paramIdx++}`); params.push(description); }
  if (status !== undefined) { sets.push(`status = $${paramIdx++}`); params.push(status); }
  if (priority !== undefined) { sets.push(`priority = $${paramIdx++}`); params.push(priority); }
  if (assigned_to !== undefined) { sets.push(`assigned_to = $${paramIdx++}`); params.push(assigned_to || null); }
  if (milestone_id !== undefined) { sets.push(`milestone_id = $${paramIdx++}`); params.push(milestone_id || null); }
  if (due_date !== undefined) { sets.push(`due_date = $${paramIdx++}`); params.push(due_date || null); }
  if (estimated_minutes !== undefined) { sets.push(`estimated_minutes = $${paramIdx++}`); params.push(estimated_minutes || null); }
  if (position !== undefined) { sets.push(`position = $${paramIdx++}`); params.push(position); }

  // Track completion
  if (status === 'done') {
    sets.push(`completed_at = NOW()`);
  } else if (status && status !== 'done') {
    sets.push(`completed_at = NULL`);
  }

  if (!sets.length) {
    const err = new Error('No fields to update');
    err.statusCode = 400;
    throw err;
  }

  const result = await ctx.db.query(
    `UPDATE oc_tasks SET ${sets.join(', ')}
     WHERE id = $1 AND deleted_at IS NULL
       AND project_id IN (SELECT id FROM oc_projects WHERE owner_id = $2 AND deleted_at IS NULL)
     RETURNING *`,
    params
  );

  if (!result.rows.length) {
    const err = new Error('Task not found');
    err.statusCode = 404;
    throw err;
  }

  return { task: result.rows[0] };
};

exports.reorder = async (ctx) => {
  const { tasks } = ctx.body; // Array of { id, status, position }

  await ctx.db.transaction(async (client) => {
    for (const t of tasks) {
      await client.query(
        `UPDATE oc_tasks SET status = $2, position = $3
         WHERE id = $1 AND deleted_at IS NULL
           AND project_id IN (SELECT id FROM oc_projects WHERE owner_id = $4 AND deleted_at IS NULL)`,
        [t.id, t.status, t.position, ctx.user.id]
      );
    }
  });

  return { reordered: tasks.length };
};

exports.remove = async (ctx) => {
  const result = await ctx.db.query(
    `UPDATE oc_tasks SET deleted_at = NOW()
     WHERE id = $1 AND deleted_at IS NULL
       AND project_id IN (SELECT id FROM oc_projects WHERE owner_id = $2 AND deleted_at IS NULL)
     RETURNING id`,
    [ctx.params.id, ctx.user.id]
  );

  if (!result.rows.length) {
    const err = new Error('Task not found');
    err.statusCode = 404;
    throw err;
  }

  return { deleted: true };
};
