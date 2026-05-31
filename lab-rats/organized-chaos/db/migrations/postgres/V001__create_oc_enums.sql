-- Migration: Create Organized Chaos enum types
-- Source: lab-rats/organized-chaos
-- Version: 1
-- Created: 2026-05-31
-- Description: Enums for project status, task status, and priority levels

-- Add 'organized-chaos' to the website enum
ALTER TYPE enum_website ADD VALUE IF NOT EXISTS 'organized-chaos';

-- Project lifecycle status
CREATE TYPE enum_oc_project_status AS ENUM (
  'planning',
  'active',
  'on_hold',
  'completed',
  'archived'
);

-- Task workflow status (Kanban columns)
CREATE TYPE enum_oc_task_status AS ENUM (
  'backlog',
  'todo',
  'in_progress',
  'in_review',
  'done',
  'cancelled',
  'not_required'
);

-- Priority levels
CREATE TYPE enum_oc_priority AS ENUM (
  'low',
  'medium',
  'high',
  'critical'
);
