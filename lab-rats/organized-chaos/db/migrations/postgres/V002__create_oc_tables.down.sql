-- Rollback: Drop Organized Chaos core tables
-- Drop in reverse dependency order

DROP TABLE IF EXISTS oc_time_entries CASCADE;
DROP TABLE IF EXISTS oc_comments CASCADE;
DROP TABLE IF EXISTS oc_task_labels CASCADE;
DROP TABLE IF EXISTS oc_labels CASCADE;
DROP TABLE IF EXISTS oc_tasks CASCADE;
DROP TABLE IF EXISTS oc_milestones CASCADE;
DROP TABLE IF EXISTS oc_projects CASCADE;
