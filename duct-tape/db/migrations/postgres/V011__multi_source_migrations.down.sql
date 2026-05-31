-- Rollback: Upgrade schema_migrations for multi-source support
-- Version: 11
-- Created: 2026-05-31

-- Drop the index
DROP INDEX IF EXISTS idx_schema_migrations_source;

-- Drop composite primary key
ALTER TABLE schema_migrations DROP CONSTRAINT schema_migrations_pkey;

-- Remove source and source_name columns
ALTER TABLE schema_migrations DROP COLUMN source;
ALTER TABLE schema_migrations DROP COLUMN source_name;

-- Restore original single-column primary key
ALTER TABLE schema_migrations ADD PRIMARY KEY (version);
