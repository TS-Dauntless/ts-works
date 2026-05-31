'use strict';

/**
 * Dashboard handler for Organized Chaos.
 */

exports.get = async (ctx) => {
  const userId = ctx.user.id;

  // Active projects summary
  const projects = await ctx.db.query(
    `SELECT id, title, status, priority, due_date,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS task_count,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL AND t.status = 'done') AS done_count
    FROM oc_projects p
    WHERE p.owner_id = $1 AND p.deleted_at IS NULL AND p.status IN ('planning', 'active')
    ORDER BY p.updated_at DESC
    LIMIT 10`,
    [userId]
  );

  // Overdue tasks
  const overdue = await ctx.db.query(
    `SELECT t.id, t.title, t.due_date, t.priority, t.status, p.title AS project_title
     FROM oc_tasks t
     JOIN oc_projects p ON p.id = t.project_id AND p.owner_id = $1
     WHERE t.deleted_at IS NULL
       AND t.due_date < CURRENT_DATE
       AND t.status NOT IN ('done', 'cancelled', 'not_required')
     ORDER BY t.due_date ASC
     LIMIT 20`,
    [userId]
  );

  // Upcoming milestones (next 14 days)
  const milestones = await ctx.db.query(
    `SELECT m.id, m.title, m.due_date, p.title AS project_title,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.milestone_id = m.id AND t.deleted_at IS NULL) AS task_count,
      (SELECT COUNT(*) FROM oc_tasks t WHERE t.milestone_id = m.id AND t.deleted_at IS NULL AND t.status = 'done') AS done_count
     FROM oc_milestones m
     JOIN oc_projects p ON p.id = m.project_id AND p.owner_id = $1
     WHERE m.deleted_at IS NULL AND m.completed_at IS NULL
       AND m.due_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '14 days'
     ORDER BY m.due_date ASC
     LIMIT 10`,
    [userId]
  );

  // Recent activity (tasks updated in last 7 days)
  const recentTasks = await ctx.db.query(
    `SELECT t.id, t.title, t.status, t.updated_at, p.title AS project_title
     FROM oc_tasks t
     JOIN oc_projects p ON p.id = t.project_id AND p.owner_id = $1
     WHERE t.deleted_at IS NULL AND t.updated_at > NOW() - INTERVAL '7 days'
     ORDER BY t.updated_at DESC
     LIMIT 15`,
    [userId]
  );

  // Time tracked this week
  const weekTime = await ctx.db.query(
    `SELECT COALESCE(SUM(te.duration_minutes), 0) AS total_minutes
     FROM oc_time_entries te
     WHERE te.user_id = $1 AND te.deleted_at IS NULL
       AND te.logged_date >= date_trunc('week', CURRENT_DATE)`,
    [userId]
  );

  return {
    projects: projects.rows,
    overdue_tasks: overdue.rows,
    upcoming_milestones: milestones.rows,
    recent_activity: recentTasks.rows,
    week_time_minutes: parseInt(weekTime.rows[0].total_minutes),
  };
};
