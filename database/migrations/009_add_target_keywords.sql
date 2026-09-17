-- Migration 009: Add target_keywords to campaigns
-- Adds a text array for keyword-based lead filtering (matches against lead title, company, industry)

ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_keywords TEXT[] DEFAULT '{}';
