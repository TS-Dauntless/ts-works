-- Migration: Create supporting tables (email verification, password reset, settings)
-- Version: 6
-- Created: 2026-05-31

CREATE TABLE email_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    token_hash VARCHAR(128) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    verified_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_email_verifications_token ON email_verifications (token_hash) WHERE deleted_at IS NULL;
CREATE INDEX idx_email_verifications_user_id ON email_verifications (user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_email_verifications_expires_at ON email_verifications (expires_at) WHERE verified_at IS NULL AND deleted_at IS NULL;

CREATE TABLE password_reset_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    token_hash VARCHAR(128) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ NULL,
    ip_address INET NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_password_resets_token ON password_reset_requests (token_hash) WHERE deleted_at IS NULL;
CREATE INDEX idx_password_resets_user_id ON password_reset_requests (user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_password_resets_expires_at ON password_reset_requests (expires_at) WHERE used_at IS NULL AND deleted_at IS NULL;

CREATE TABLE user_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    settings JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_user_settings_user_id ON user_settings (user_id) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_user_settings_updated_at
    BEFORE UPDATE ON user_settings
    FOR EACH ROW
    EXECUTE FUNCTION trigger_set_updated_at();
