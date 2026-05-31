-- Rollback: Add website origin tracking
-- Version: 9
-- Created: 2026-05-31

DROP TRIGGER IF EXISTS trg_user_website_activity_updated_at ON user_website_activity;
DROP TABLE IF EXISTS user_website_activity;
ALTER TABLE login_attempts DROP COLUMN IF EXISTS website;
ALTER TABLE users DROP COLUMN IF EXISTS origin_website;
DROP TYPE IF EXISTS enum_website;
