-- Migration: Extend enum_website with ships and lab values
-- Version: 10
-- Created: 2026-05-31

ALTER TYPE enum_website ADD VALUE IF NOT EXISTS 'ships';
ALTER TYPE enum_website ADD VALUE IF NOT EXISTS 'lab';
