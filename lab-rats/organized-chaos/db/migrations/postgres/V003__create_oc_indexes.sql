-- Migration: Create Organized Chaos indexes
-- Source: lab-rats/organized-chaos
-- Version: 3
-- Created: 2026-05-31
-- Description: Performance indexes for common query patterns

-- Projects: owner lookup, status filter
CREATE INDEX idx_oc_projects_owner ON oc_projects (owner_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_oc_projects_status ON oc_projects (status) WHERE deleted_at IS NULL;

-- Milestones: project lookup, ordering
CREATE INDEX idx_oc_milestones_project ON oc_milestones (project_id, sort_order) WHERE deleted_at IS NULL;

-- Tasks: project + status (kanban board query)
CREATE INDEX idx_oc_tasks_project_status ON oc_tasks (project_id, status, position) WHERE deleted_at IS NULL;
-- Tasks: assigned user
CREATE INDEX idx_oc_tasks_assigned ON oc_tasks (assigned_to) WHERE deleted_at IS NULL AND assigned_to IS NOT NULL;
-- Tasks: parent task (subtasks lookup)
CREATE INDEX idx_oc_tasks_parent ON oc_tasks (parent_task_id) WHERE deleted_at IS NULL AND parent_task_id IS NOT NULL;
-- Tasks: milestone grouping
CREATE INDEX idx_oc_tasks_milestone ON oc_tasks (milestone_id) WHERE deleted_at IS NULL AND milestone_id IS NOT NULL;
-- Tasks: due date for overdue queries
CREATE INDEX idx_oc_tasks_due_date ON oc_tasks (due_date) WHERE deleted_at IS NULL AND due_date IS NOT NULL AND status NOT IN ('done', 'cancelled', 'not_required');

-- Labels: owner lookup
CREATE INDEX idx_oc_labels_owner ON oc_labels (owner_id) WHERE deleted_at IS NULL;

-- Comments: task lookup
CREATE INDEX idx_oc_comments_task ON oc_comments (task_id, created_at) WHERE deleted_at IS NULL;

-- Time entries: task lookup, user+date for reporting
CREATE INDEX idx_oc_time_entries_task ON oc_time_entries (task_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_oc_time_entries_user_date ON oc_time_entries (user_id, logged_date) WHERE deleted_at IS NULL;
