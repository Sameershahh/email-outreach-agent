-- =============================================================================
-- AI Email Outreach Agent - Row Level Security Policies
-- =============================================================================

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_ai_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE campaign_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE outreach_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

-- Service role bypass (allows server-side operations with service_role key)
CREATE POLICY service_role_all_users ON users FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_email_accounts ON email_accounts FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_ai_accounts ON ai_accounts FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_account_ai_config ON account_ai_config FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_campaigns ON campaigns FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_leads ON leads FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_templates ON templates FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_assets ON assets FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_rules ON rules FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_campaign_leads ON campaign_leads FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_email_queue ON email_queue FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_emails ON emails FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_email_events ON email_events FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_replies ON replies FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_followups ON followups FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_outreach_jobs ON outreach_jobs FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_activity_log ON activity_log FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_settings ON settings FOR ALL
  USING (auth.role() = 'service_role');

-- Anon read policies (for public-facing pages if needed)
-- V1 uses server-side only access, so these are minimal
CREATE POLICY anon_read_settings ON settings FOR SELECT
  USING (true);
