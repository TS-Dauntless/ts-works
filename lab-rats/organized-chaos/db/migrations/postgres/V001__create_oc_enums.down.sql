-- Rollback: Drop Organized Chaos enum types
-- NOTE: Cannot remove a value from an existing enum in PostgreSQL.
-- The enum_website value 'organized-chaos' will remain.

DROP TYPE IF EXISTS enum_oc_priority;
DROP TYPE IF EXISTS enum_oc_task_status;
DROP TYPE IF EXISTS enum_oc_project_status;
