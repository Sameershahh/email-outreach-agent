-- Migration 006: Add campaign targeting filters
-- Adds target_roles and target_job_types to campaigns for lead filtering

ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_roles TEXT[] DEFAULT '{}';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_job_types TEXT[] DEFAULT '{}';
