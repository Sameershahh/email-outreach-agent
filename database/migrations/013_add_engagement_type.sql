-- Migration 013: Add engagement_type to leads and campaigns
-- engagement_type: 'job' (default) or 'freelance' (covers freelance, contract, project)

-- Leads table: add engagement_type column
ALTER TABLE leads ADD COLUMN IF NOT EXISTS engagement_type TEXT DEFAULT 'job';

-- Campaigns table: add engagement_type column (null = both types)
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS engagement_type TEXT;

-- Update existing leads to have 'job' as default
UPDATE leads SET engagement_type = 'job' WHERE engagement_type IS NULL;

-- Create index for faster filtering
CREATE INDEX IF NOT EXISTS idx_leads_engagement_type ON leads(engagement_type);
CREATE INDEX IF NOT EXISTS idx_campaigns_engagement_type ON campaigns(engagement_type);
