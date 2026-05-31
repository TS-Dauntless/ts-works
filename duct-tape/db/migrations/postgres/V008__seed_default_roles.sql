-- Migration: Seed default roles and permissions
-- Version: 8
-- Created: 2026-05-31

-- Default roles
INSERT INTO roles (id, name, description) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'admin', 'Full system access'),
    ('a0000000-0000-0000-0000-000000000002', 'moderator', 'Content moderation access'),
    ('a0000000-0000-0000-0000-000000000003', 'member', 'Standard authenticated user');

-- Default permissions
INSERT INTO permissions (id, resource, action, description) VALUES
    ('b0000000-0000-0000-0000-000000000001', 'users', 'read', 'View user information'),
    ('b0000000-0000-0000-0000-000000000002', 'users', 'write', 'Create/update users'),
    ('b0000000-0000-0000-0000-000000000003', 'users', 'delete', 'Soft-delete users'),
    ('b0000000-0000-0000-0000-000000000004', 'roles', 'read', 'View roles'),
    ('b0000000-0000-0000-0000-000000000005', 'roles', 'write', 'Create/update roles'),
    ('b0000000-0000-0000-0000-000000000006', 'roles', 'assign', 'Assign roles to users'),
    ('b0000000-0000-0000-0000-000000000007', 'audit', 'read', 'View audit logs'),
    ('b0000000-0000-0000-0000-000000000008', 'settings', 'read', 'View system settings'),
    ('b0000000-0000-0000-0000-000000000009', 'settings', 'write', 'Modify system settings');

-- Admin gets all permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'a0000000-0000-0000-0000-000000000001', id FROM permissions;

-- Moderator gets read + user management
INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001'),
    ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002'),
    ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000004'),
    ('a0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000007');

-- Member gets basic read
INSERT INTO role_permissions (role_id, permission_id) VALUES
    ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001'),
    ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000004'),
    ('a0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000008');
