-- Migration: Create user profiles
-- Version: 3
-- Created: 2026-05-31

CREATE TABLE user_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    display_name VARCHAR(128) NULL,
    avatar_url TEXT NULL,
    bio TEXT NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    locale VARCHAR(16) NOT NULL DEFAULT 'en',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_user_profiles_user_id ON user_profiles (user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_user_profiles_deleted_at ON user_profiles (deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TRIGGER trg_user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION trigger_set_updated_at();
