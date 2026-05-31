-- Rollback: Create supporting tables
-- Version: 6
-- Created: 2026-05-31

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON user_settings;
DROP TABLE IF EXISTS user_settings;
DROP TABLE IF EXISTS password_reset_requests;
DROP TABLE IF EXISTS email_verifications;
