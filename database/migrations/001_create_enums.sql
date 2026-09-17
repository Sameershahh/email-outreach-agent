-- =============================================================================
-- AI Email Outreach Agent - Enum Types
-- =============================================================================

-- Account status enum
CREATE TYPE account_status AS ENUM (
  'connected',
  'paused',
  'disconnected',
  'error'
);

-- Campaign status enum
CREATE TYPE campaign_status AS ENUM (
  'draft',
  'active',
  'paused',
  'completed',
  'archived'
);

-- Lead status enum
CREATE TYPE lead_status AS ENUM (
  'new',
  'pending',
  'classified',
  'generated',
  'approval_required',
  'approved',
  'scheduled',
  'sending',
  'reached',
  'replied',
  'positive',
  'negative',
  'follow_up',
  'converted',
  'bounced',
  'unsubscribed',
  'stopped',
  'failed'
);

-- Opportunity type enum
CREATE TYPE opportunity_type AS ENUM (
  'job',
  'freelance',
  'remote_job',
  'internship',
  'client_prospect',
  'general_outreach',
  'unknown'
);

-- Skill category enum
CREATE TYPE skill_category AS ENUM (
  'python',
  'ai_ml',
  'web_development',
  'next_js',
  'django',
  'data',
  'amazon',
  'automation',
  'other'
);

-- Email queue status enum
CREATE TYPE queue_status AS ENUM (
  'draft',
  'generated',
  'approved',
  'scheduled',
  'processing',
  'sent',
  'failed',
  'bounced',
  'stopped'
);

-- Email status enum
CREATE TYPE email_status AS ENUM (
  'sent',
  'delivered',
  'failed',
  'bounced'
);

-- Reply classification enum
CREATE TYPE reply_classification AS ENUM (
  'positive',
  'interested',
  'request_for_cv',
  'request_for_call',
  'follow_up_later',
  'negative',
  'not_relevant',
  'auto_reply',
  'unknown'
);

-- Follow-up status enum
CREATE TYPE followup_status AS ENUM (
  'scheduled',
  'sent',
  'stopped',
  'failed'
);

-- Outreach job status enum
CREATE TYPE outreach_job_status AS ENUM (
  'pending',
  'running',
  'paused',
  'completed',
  'failed'
);

-- AI provider enum
CREATE TYPE ai_provider AS ENUM (
  'gemini',
  'openai',
  'anthropic'
);

-- Campaign lead status enum
CREATE TYPE campaign_lead_status AS ENUM (
  'pending',
  'processing',
  'sent',
  'replied',
  'stopped',
  'failed'
);
