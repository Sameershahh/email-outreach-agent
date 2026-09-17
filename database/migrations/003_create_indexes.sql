-- =============================================================================
-- AI Email Outreach Agent - Indexes
-- =============================================================================

-- users
CREATE INDEX idx_users_email ON users(email);

-- email_accounts
CREATE INDEX idx_email_accounts_user_id ON email_accounts(user_id);
CREATE INDEX idx_email_accounts_status ON email_accounts(status);
CREATE INDEX idx_email_accounts_email ON email_accounts(email);

-- ai_accounts
CREATE INDEX idx_ai_accounts_user_id ON ai_accounts(user_id);
CREATE INDEX idx_ai_accounts_status ON ai_accounts(status);

-- account_ai_config
CREATE INDEX idx_account_ai_config_email ON account_ai_config(email_account_id);
CREATE INDEX idx_account_ai_config_ai ON account_ai_config(ai_account_id);

-- campaigns
CREATE INDEX idx_campaigns_user_id ON campaigns(user_id);
CREATE INDEX idx_campaigns_status ON campaigns(status);

-- leads
CREATE INDEX idx_leads_email ON leads(email);
CREATE INDEX idx_leads_status ON leads(status);
CREATE INDEX idx_leads_user_id ON leads(user_id);
CREATE INDEX idx_leads_company ON leads(company);
CREATE INDEX idx_leads_opportunity_type ON leads(opportunity_type);
CREATE INDEX idx_leads_category ON leads(category);

-- templates
CREATE INDEX idx_templates_user_id ON templates(user_id);
CREATE INDEX idx_templates_active ON templates(active);
CREATE INDEX idx_templates_type ON templates(type);

-- assets
CREATE INDEX idx_assets_user_id ON assets(user_id);
CREATE INDEX idx_assets_active ON assets(active);

-- rules
CREATE INDEX idx_rules_campaign_id ON rules(campaign_id);
CREATE INDEX idx_rules_active ON rules(active);
CREATE INDEX idx_rules_priority ON rules(priority);

-- campaign_leads
CREATE INDEX idx_campaign_leads_campaign_id ON campaign_leads(campaign_id);
CREATE INDEX idx_campaign_leads_lead_id ON campaign_leads(lead_id);
CREATE INDEX idx_campaign_leads_status ON campaign_leads(status);

-- email_queue
CREATE INDEX idx_email_queue_status ON email_queue(status);
CREATE INDEX idx_email_queue_scheduled_at ON email_queue(scheduled_at);
CREATE INDEX idx_email_queue_email_account_id ON email_queue(email_account_id);
CREATE INDEX idx_email_queue_campaign_id ON email_queue(campaign_id);
CREATE INDEX idx_email_queue_lead_id ON email_queue(lead_id);
CREATE INDEX idx_email_queue_thread_id ON email_queue(thread_id);

-- emails
CREATE INDEX idx_emails_lead_id ON emails(lead_id);
CREATE INDEX idx_emails_thread_id ON emails(thread_id);
CREATE INDEX idx_emails_campaign_id ON emails(campaign_id);
CREATE INDEX idx_emails_email_account_id ON emails(email_account_id);
CREATE INDEX idx_emails_sent_at ON emails(sent_at);
CREATE INDEX idx_emails_provider_message_id ON emails(provider_message_id);

-- email_events
CREATE INDEX idx_email_events_email_id ON email_events(email_id);
CREATE INDEX idx_email_events_event_type ON email_events(event_type);
CREATE INDEX idx_email_events_event_timestamp ON email_events(event_timestamp);

-- replies
CREATE INDEX idx_replies_lead_id ON replies(lead_id);
CREATE INDEX idx_replies_thread_id ON replies(thread_id);
CREATE INDEX idx_replies_email_id ON replies(email_id);
CREATE INDEX idx_replies_classification ON replies(classification);
CREATE INDEX idx_replies_received_at ON replies(received_at);

-- followups
CREATE INDEX idx_followups_status ON followups(status);
CREATE INDEX idx_followups_scheduled_at ON followups(scheduled_at);
CREATE INDEX idx_followups_campaign_id ON followups(campaign_id);
CREATE INDEX idx_followups_lead_id ON followups(lead_id);
CREATE INDEX idx_followups_email_account_id ON followups(email_account_id);

-- outreach_jobs
CREATE INDEX idx_outreach_jobs_user_id ON outreach_jobs(user_id);
CREATE INDEX idx_outreach_jobs_status ON outreach_jobs(status);
CREATE INDEX idx_outreach_jobs_campaign_id ON outreach_jobs(campaign_id);
CREATE INDEX idx_outreach_jobs_email_account_id ON outreach_jobs(email_account_id);

-- activity_log
CREATE INDEX idx_activity_log_user_id ON activity_log(user_id);
CREATE INDEX idx_activity_log_event_type ON activity_log(event_type);
CREATE INDEX idx_activity_log_entity ON activity_log(entity_type, entity_id);
CREATE INDEX idx_activity_log_created_at ON activity_log(created_at);

-- Unique constraints
CREATE UNIQUE INDEX idx_leads_email_user ON leads(user_id, email);
CREATE UNIQUE INDEX idx_email_queue_campaign_lead_seq ON email_queue(campaign_id, lead_id, sequence_number);
CREATE UNIQUE INDEX idx_campaign_leads_unique ON campaign_leads(campaign_id, lead_id);
CREATE UNIQUE INDEX idx_followups_campaign_lead_seq ON followups(campaign_id, lead_id, sequence);
