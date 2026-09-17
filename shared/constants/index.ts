export const LEAD_STATUSES = [
  "new", "pending", "classified", "generated", "approval_required",
  "approved", "scheduled", "sending", "reached", "replied",
  "positive", "negative", "follow_up", "converted", "bounced",
  "unsubscribed", "stopped", "failed",
] as const;

export const CAMPAIGN_STATUSES = ["draft", "active", "paused", "completed", "archived"] as const;

export const QUEUE_STATUSES = [
  "draft", "generated", "approved", "scheduled", "processing",
  "sent", "failed", "bounced", "stopped",
] as const;

export const OPPORTUNITY_TYPES = [
  "job", "freelance", "remote_job", "internship",
  "client_prospect", "general_outreach", "unknown",
] as const;

export const SKILL_CATEGORIES = [
  "python", "ai_ml", "web_development", "next_js", "django",
  "data", "amazon", "automation", "other",
] as const;

export const REPLY_CLASSIFICATIONS = [
  "positive", "interested", "request_for_cv", "request_for_call",
  "follow_up_later", "negative", "not_relevant", "auto_reply", "unknown",
] as const;

export const ACTIVITY_EVENT_TYPES = [
  "lead_imported", "lead_classified", "email_generated", "email_approved",
  "email_scheduled", "email_sent", "email_failed", "reply_received",
  "reply_classified", "followup_scheduled", "followup_sent", "followup_stopped",
  "campaign_started", "campaign_paused", "account_connected", "account_disconnected",
] as const;

export const FOLLOWUP_INTERVALS = {
  followup_1_days: 4,
  followup_2_days: 9,
} as const;

export const DEFAULT_DAILY_LIMITS = {
  global: 100,
  per_account: 50,
  per_campaign: 50,
} as const;
