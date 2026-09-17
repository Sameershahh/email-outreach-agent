-- Migration 014: Add follow-up fields for failure tracking, content storage, and new statuses
-- Adds failure_reason, subject, body, template_id, asset_id to followups
-- Adds processing, skipped_replied, cancelled to followup_status enum

-- Add new enum values to followup_status
ALTER TYPE followup_status ADD VALUE IF NOT EXISTS 'processing';
ALTER TYPE followup_status ADD VALUE IF NOT EXISTS 'skipped_replied';
ALTER TYPE followup_status ADD VALUE IF NOT EXISTS 'cancelled';

-- Add failure_reason column
ALTER TABLE followups ADD COLUMN IF NOT EXISTS failure_reason TEXT;

-- Add subject and body columns for storing generated content
ALTER TABLE followups ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE followups ADD COLUMN IF NOT EXISTS body TEXT;

-- Add template_id and asset_id for tracking which resources were used
ALTER TABLE followups ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES templates(id) ON DELETE SET NULL;
ALTER TABLE followups ADD COLUMN IF NOT EXISTS asset_id UUID REFERENCES assets(id) ON DELETE SET NULL;
