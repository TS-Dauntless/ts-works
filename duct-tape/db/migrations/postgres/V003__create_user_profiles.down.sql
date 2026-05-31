-- Rollback: Create user profiles
-- Version: 3
-- Created: 2026-05-31

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON user_profiles;
DROP TABLE IF EXISTS user_profiles;
