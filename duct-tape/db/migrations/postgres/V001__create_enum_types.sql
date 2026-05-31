-- Migration: Create enum types
-- Version: 1
-- Created: 2026-05-31

-- User status enum
CREATE TYPE enum_user_status AS ENUM ('pending', 'active', 'suspended', 'deactivated');

-- MFA method enum
CREATE TYPE enum_mfa_method AS ENUM ('totp', 'webauthn', 'sms');
