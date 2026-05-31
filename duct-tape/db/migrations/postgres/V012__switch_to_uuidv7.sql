-- Migration: Switch to UUIDv7 for time-sortable primary keys
-- Source: baseline/core
-- Version: 12
-- Created: 2026-05-31
-- Description: Enables pg_uuidv7 extension and alters all table defaults
--   from gen_random_uuid() (v4) to uuid_generate_v7() (v7).
--   UUIDv7 embeds a timestamp, making PKs naturally sortable by creation time.

-- Step 1: Enable the pg_uuidv7 extension
-- NOTE: Requires superuser to have pre-created the extension, or the DB user
-- must have CREATE privilege on the database. Run as superuser first if needed:
--   sudo -u postgres psql -d ts_works -c "CREATE EXTENSION IF NOT EXISTS pg_uuidv7;"
CREATE EXTENSION IF NOT EXISTS pg_uuidv7;

-- Step 2: Alter all table defaults from gen_random_uuid() to uuid_generate_v7()
ALTER TABLE users ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE user_profiles ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE roles ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE permissions ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE user_roles ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE role_permissions ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE user_credentials ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE oauth_connections ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE mfa_settings ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE login_attempts ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE user_website_activity ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE email_verifications ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE password_reset_requests ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE user_settings ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE audit_logs ALTER COLUMN id SET DEFAULT uuid_generate_v7();
ALTER TABLE entity_versions ALTER COLUMN id SET DEFAULT uuid_generate_v7();
