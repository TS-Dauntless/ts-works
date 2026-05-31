-- Migration: Add website origin tracking
-- Version: 9
-- Created: 2026-05-31

-- Enum for websites in the ecosystem
CREATE TYPE enum_website AS ENUM ('mothership');

-- Track which website the user originally signed up from
ALTER TABLE users ADD COLUMN origin_website enum_website NOT NULL DEFAULT 'mothership';

-- Track which website the login attempt was made from
ALTER TABLE login_attempts ADD COLUMN website enum_website NOT NULL DEFAULT 'mothership';

-- Table: track every website a user has logged into / visited
CREATE TABLE user_website_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    website enum_website NOT NULL,
    first_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    visit_count INTEGER NOT NULL DEFAULT 1,
    login_count INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

-- One row per user per website
CREATE UNIQUE INDEX uq_user_website_activity ON user_website_activity (user_id, website) WHERE deleted_at IS NULL;
CREATE INDEX idx_user_website_activity_website ON user_website_activity (website) WHERE deleted_at IS NULL;
CREATE INDEX idx_user_website_activity_last_visited ON user_website_activity (last_visited_at) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_user_website_activity_updated_at
    BEFORE UPDATE ON user_website_activity
    FOR EACH ROW
    EXECUTE FUNCTION trigger_set_updated_at();
