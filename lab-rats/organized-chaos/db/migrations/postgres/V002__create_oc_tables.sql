-- Migration: Create Organized Chaos core tables
-- Source: lab-rats/organized-chaos
-- Version: 2
-- Created: 2026-05-31
-- Description: Projects, milestones, tasks, labels, comments, and time entries

-- =============================================================================
-- Projects
-- =============================================================================
CREATE TABLE oc_projects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  owner_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(256) NOT NULL,
  description TEXT,
  status enum_oc_project_status NOT NULL DEFAULT 'planning',
  priority enum_oc_priority NOT NULL DEFAULT 'medium',
  start_date DATE,
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_oc_projects_updated_at
  BEFORE UPDATE ON oc_projects
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- =============================================================================
-- Milestones
-- =============================================================================
CREATE TABLE oc_milestones (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  project_id UUID NOT NULL REFERENCES oc_projects(id),
  title VARCHAR(256) NOT NULL,
  description TEXT,
  due_date DATE,
  completed_at TIMESTAMPTZ,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_oc_milestones_updated_at
  BEFORE UPDATE ON oc_milestones
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- =============================================================================
-- Tasks
-- =============================================================================
CREATE TABLE oc_tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  project_id UUID NOT NULL REFERENCES oc_projects(id),
  milestone_id UUID REFERENCES oc_milestones(id),
  parent_task_id UUID REFERENCES oc_tasks(id),
  title VARCHAR(512) NOT NULL,
  description TEXT,
  status enum_oc_task_status NOT NULL DEFAULT 'backlog',
  priority enum_oc_priority NOT NULL DEFAULT 'medium',
  assigned_to UUID REFERENCES users(id),
  due_date DATE,
  position INTEGER NOT NULL DEFAULT 0,
  estimated_minutes INTEGER,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_oc_tasks_updated_at
  BEFORE UPDATE ON oc_tasks
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- =============================================================================
-- Labels
-- =============================================================================
CREATE TABLE oc_labels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  owner_id UUID NOT NULL REFERENCES users(id),
  name VARCHAR(64) NOT NULL,
  color VARCHAR(7) NOT NULL DEFAULT '#6366f1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_oc_labels_updated_at
  BEFORE UPDATE ON oc_labels
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- =============================================================================
-- Task-Label junction (many-to-many)
-- =============================================================================
CREATE TABLE oc_task_labels (
  task_id UUID NOT NULL REFERENCES oc_tasks(id) ON DELETE CASCADE,
  label_id UUID NOT NULL REFERENCES oc_labels(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (task_id, label_id)
);

-- =============================================================================
-- Comments
-- =============================================================================
CREATE TABLE oc_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  task_id UUID NOT NULL REFERENCES oc_tasks(id),
  author_id UUID NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_oc_comments_updated_at
  BEFORE UPDATE ON oc_comments
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- =============================================================================
-- Time Entries
-- =============================================================================
CREATE TABLE oc_time_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  task_id UUID NOT NULL REFERENCES oc_tasks(id),
  user_id UUID NOT NULL REFERENCES users(id),
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  description TEXT,
  logged_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE TRIGGER trg_oc_time_entries_updated_at
  BEFORE UPDATE ON oc_time_entries
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
