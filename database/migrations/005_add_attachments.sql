-- Migration 005: Add file attachment support
-- Adds attachment_ids to campaigns and file metadata to assets

-- Add attachment_ids (JSON array of asset UUIDs) to campaigns
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS attachment_ids UUID[] DEFAULT '{}';

-- Add file metadata columns to assets
ALTER TABLE assets ADD COLUMN IF NOT EXISTS original_filename TEXT;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS mime_type TEXT;
ALTER TABLE assets ADD COLUMN IF NOT EXISTS file_size BIGINT;

-- Create Supabase Storage bucket for email attachments
-- (Run via Supabase Dashboard > Storage > New Bucket, or via API)
-- Bucket name: email-assets
-- Public: false (private, accessed via signed URLs or service role)
