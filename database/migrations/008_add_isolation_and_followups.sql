-- Migration 008: Multi-account isolation + follow-up config + custom prompt
-- Adds email_account_id to leads, campaigns, and assets; follow-up fields; custom_prompt

-- Lead isolation: which email account imported this lead
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email_account_id UUID REFERENCES email_accounts(id) ON DELETE SET NULL;

-- Campaign isolation: which email account this campaign sends from
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS email_account_id UUID REFERENCES email_accounts(id) ON DELETE SET NULL;

-- Asset isolation: which email account this asset belongs to
ALTER TABLE assets ADD COLUMN IF NOT EXISTS email_account_id UUID REFERENCES email_accounts(id) ON DELETE SET NULL;

-- Custom campaign instructions for AI prompt
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS custom_prompt TEXT;

-- Follow-up configuration
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS followup_delay_days INTEGER NOT NULL DEFAULT 3;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS max_followups INTEGER NOT NULL DEFAULT 2;

-- Lead job title / position fields for richer targeting
ALTER TABLE leads ADD COLUMN IF NOT EXISTS job_title TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS position TEXT;

-- Indexes for isolation queries
CREATE INDEX IF NOT EXISTS idx_leads_email_account ON leads(email_account_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_email_account ON campaigns(email_account_id);
CREATE INDEX IF NOT EXISTS idx_assets_email_account ON assets(email_account_id);
