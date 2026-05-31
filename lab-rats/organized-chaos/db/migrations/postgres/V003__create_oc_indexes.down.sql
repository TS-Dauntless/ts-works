-- Rollback: Drop Organized Chaos indexes

DROP INDEX IF EXISTS idx_oc_projects_owner;
DROP INDEX IF EXISTS idx_oc_projects_status;
DROP INDEX IF EXISTS idx_oc_milestones_project;
DROP INDEX IF EXISTS idx_oc_tasks_project_status;
DROP INDEX IF EXISTS idx_oc_tasks_assigned;
DROP INDEX IF EXISTS idx_oc_tasks_parent;
DROP INDEX IF EXISTS idx_oc_tasks_milestone;
DROP INDEX IF EXISTS idx_oc_tasks_due_date;
DROP INDEX IF EXISTS idx_oc_labels_owner;
DROP INDEX IF EXISTS idx_oc_comments_task;
DROP INDEX IF EXISTS idx_oc_time_entries_task;
DROP INDEX IF EXISTS idx_oc_time_entries_user_date;
