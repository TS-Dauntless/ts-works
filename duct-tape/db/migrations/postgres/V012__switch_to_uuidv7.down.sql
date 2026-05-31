-- Rollback: Switch to UUIDv7 for time-sortable primary keys
-- Source: baseline/core
-- Version: 12
-- Created: 2026-05-31

-- Revert all table defaults back to gen_random_uuid()
ALTER TABLE users ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE user_profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE roles ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE permissions ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE user_roles ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE role_permissions ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE user_credentials ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE oauth_connections ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE mfa_settings ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE login_attempts ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE user_website_activity ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE email_verifications ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE password_reset_requests ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE user_settings ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE audit_logs ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE entity_versions ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Drop the extension
DROP EXTENSION IF EXISTS pg_uuidv7;
