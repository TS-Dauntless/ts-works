-- Migration: Create auth tables (credentials, OAuth, MFA, login attempts)
-- Version: 5
-- Created: 2026-05-31

CREATE TABLE user_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    password_hash TEXT NOT NULL,
    algorithm VARCHAR(32) NOT NULL DEFAULT 'argon2id',
    last_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_user_credentials_user_id ON user_credentials (user_id) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_user_credentials_updated_at
    BEFORE UPDATE ON user_credentials
    FOR EACH ROW
    EXECUTE FUNCTION trigger_set_updated_at();

CREATE TABLE oauth_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    provider VARCHAR(64) NOT NULL,
    provider_user_id VARCHAR(256) NOT NULL,
    access_token_enc TEXT NULL,
    refresh_token_enc TEXT NULL,
    token_expires_at TIMESTAMPTZ NULL,
    scopes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_oauth_provider_user ON oauth_connections (provider, provider_user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_oauth_connections_user_id ON oauth_connections (user_id) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_oauth_connections_updated_at
    BEFORE UPDATE ON oauth_connections
    FOR EACH ROW
    EXECUTE FUNCTION trigger_set_updated_at();

CREATE TABLE mfa_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    method enum_mfa_method NOT NULL,
    secret_enc TEXT NULL,
    backup_codes_enc TEXT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT false,
    verified_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_mfa_settings_user_id ON mfa_settings (user_id) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_mfa_settings_updated_at
    BEFORE UPDATE ON mfa_settings
    FOR EACH ROW
    EXECUTE FUNCTION trigger_set_updated_at();

CREATE TABLE login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    email VARCHAR(320) NULL,
    ip_address INET NOT NULL,
    user_agent TEXT NULL,
    success BOOLEAN NOT NULL,
    failure_reason VARCHAR(128) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_login_attempts_user_id ON login_attempts (user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_login_attempts_ip ON login_attempts (ip_address, created_at);
CREATE INDEX idx_login_attempts_created_at ON login_attempts (created_at);
