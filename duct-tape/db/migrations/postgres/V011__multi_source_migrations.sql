-- Migration: Upgrade schema_migrations for multi-source support
-- Version: 11
-- Created: 2026-05-31
-- Description: Adds source and source_name columns to schema_migrations to support
--   migrations from baseline, mothership, ships, and lab-rats independently.
--   Existing 'name' column (migration description) is kept as-is.
--   Defaults kept so old migrator INSERT (which doesn't specify source/source_name) still works for this migration.

-- Step 1: Add new columns with defaults for existing rows (backfill as baseline/core)
ALTER TABLE schema_migrations ADD COLUMN source VARCHAR(32) NOT NULL DEFAULT 'baseline';
ALTER TABLE schema_migrations ADD COLUMN source_name VARCHAR(128) NOT NULL DEFAULT 'core';

-- Step 2: Drop old single-column primary key
ALTER TABLE schema_migrations DROP CONSTRAINT schema_migrations_pkey;

-- Step 3: Create composite primary key (source, source_name, version)
ALTER TABLE schema_migrations ADD PRIMARY KEY (source, source_name, version);

-- Step 4: Add index for fast source+source_name lookups
CREATE INDEX idx_schema_migrations_source ON schema_migrations (source, source_name);
