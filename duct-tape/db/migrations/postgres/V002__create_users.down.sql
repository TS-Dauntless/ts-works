-- Rollback: Create users table
-- Version: 2
-- Created: 2026-05-31

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
DROP FUNCTION IF EXISTS trigger_set_updated_at();
DROP TABLE IF EXISTS users;
