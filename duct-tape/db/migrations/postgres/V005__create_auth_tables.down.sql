-- Rollback: Create auth tables
-- Version: 5
-- Created: 2026-05-31

DROP TABLE IF EXISTS login_attempts;
DROP TRIGGER IF EXISTS trg_mfa_settings_updated_at ON mfa_settings;
DROP TABLE IF EXISTS mfa_settings;
DROP TRIGGER IF EXISTS trg_oauth_connections_updated_at ON oauth_connections;
DROP TABLE IF EXISTS oauth_connections;
DROP TRIGGER IF EXISTS trg_user_credentials_updated_at ON user_credentials;
DROP TABLE IF EXISTS user_credentials;
