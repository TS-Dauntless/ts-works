-- Migration: Create audit and versioning tables
-- Version: 7
-- Created: 2026-05-31

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(128) NOT NULL,
    entity_type VARCHAR(128) NOT NULL,
    entity_id UUID NULL,
    old_values JSONB NULL,
    new_values JSONB NULL,
    ip_address INET NULL,
    user_agent TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    archived_at TIMESTAMPTZ NULL,
    deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_audit_logs_user_id ON audit_logs (user_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_audit_logs_action ON audit_logs (action) WHERE deleted_at IS NULL;
CREATE INDEX idx_audit_logs_created_at ON audit_logs (created_at);
CREATE INDEX idx_audit_logs_archive_pending ON audit_logs (created_at) WHERE archived_at IS NULL AND deleted_at IS NULL;

CREATE TABLE entity_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(128) NOT NULL,
    entity_id UUID NOT NULL,
    version INTEGER NOT NULL,
    data JSONB NOT NULL,
    changed_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX uq_entity_versions_entity_ver ON entity_versions (entity_type, entity_id, version) WHERE deleted_at IS NULL;
CREATE INDEX idx_entity_versions_entity ON entity_versions (entity_type, entity_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_entity_versions_changed_by ON entity_versions (changed_by) WHERE deleted_at IS NULL;
