export type UUID = string;

export type AccountStatus = "connected" | "paused" | "disconnected" | "error";
export type CampaignStatus = "draft" | "active" | "paused" | "completed" | "archived";
export type EngagementType = "job" | "freelance";
export type LeadStatus =
  | "new" | "pending" | "classified" | "generated" | "approval_required"
  | "approved" | "scheduled" | "sending" | "reached" | "replied"
  | "positive" | "negative" | "follow_up" | "converted" | "bounced"
  | "unsubscribed" | "stopped" | "failed";
export type OpportunityType =
  | "job" | "freelance" | "remote_job" | "internship"
  | "client_prospect" | "general_outreach" | "unknown";
export type SkillCategory =
  | "python" | "ai_ml" | "web_development" | "next_js" | "django"
  | "data" | "amazon" | "automation" | "other";
export type QueueStatus =
  | "draft" | "generated" | "approved" | "scheduled" | "processing"
  | "sent" | "failed" | "bounced" | "stopped";
export type EmailStatus = "sent" | "delivered" | "failed" | "bounced";
export type ReplyClassification =
  | "positive" | "interested" | "request_for_cv" | "request_for_call"
  | "follow_up_later" | "negative" | "not_relevant" | "auto_reply" | "unknown";
export type FollowupStatus = "scheduled" | "processing" | "sent" | "skipped_replied" | "cancelled" | "failed";
export type OutreachJobStatus = "pending" | "running" | "paused" | "completed" | "failed";
export type AiProvider = "gemini" | "openai" | "anthropic";
export type CampaignLeadStatus = "pending" | "processing" | "sent" | "replied" | "stopped" | "failed";

export interface User {
  id: UUID;
  email: string;
  created_at: string;
}

export interface EmailAccount {
  id: UUID;
  user_id: UUID;
  email: string;
  provider: string;
  provider_account_id: string | null;
  oauth_credentials_encrypted: string | null;
  status: AccountStatus;
  daily_limit: number;
  sent_today: number;
  last_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AiAccount {
  id: UUID;
  user_id: UUID;
  provider: AiProvider;
  name: string;
  model: string;
  api_key_encrypted: string | null;
  status: AccountStatus;
  requests_today: number;
  tokens_today: number;
  last_reset_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountAiConfig {
  id: UUID;
  email_account_id: UUID;
  ai_account_id: UUID;
  is_default: boolean;
  created_at: string;
}

export interface Campaign {
  id: UUID;
  user_id: UUID;
  email_account_id: UUID | null;
  name: string;
  description: string | null;
  custom_prompt: string | null;
  status: CampaignStatus;
  daily_limit: number;
  default_template_id: UUID | null;
  default_asset_id: UUID | null;
  attached_asset_ids: UUID[];
  target_roles: string[];
  target_job_types: string[];
  target_keywords: string[];
  engagement_type: EngagementType | null;
  followup_enabled: boolean;
  followup_delay_days: number;
  max_followups: number;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: UUID;
  user_id: UUID;
  email_account_id: UUID | null;
  email: string;
  name: string | null;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  role: string | null;
  job_title: string | null;
  position: string | null;
  domain: string | null;
  linkedin_url: string | null;
  company_url: string | null;
  job_url: string | null;
  location: string | null;
  source: string | null;
  engagement_type: EngagementType;
  opportunity_type: OpportunityType;
  category: SkillCategory;
  classification_confidence: number | null;
  metadata: Record<string, unknown>;
  status: LeadStatus;
  created_at: string;
  updated_at: string;
}

export interface Template {
  id: UUID;
  user_id: UUID;
  name: string;
  type: string;
  subject_template: string;
  body_template: string;
  tags: string[];
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Asset {
  id: UUID;
  user_id: UUID;
  email_account_id: UUID | null;
  name: string;
  type: string;
  storage_path: string;
  description: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  tags: string[];
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Rule {
  id: UUID;
  campaign_id: UUID;
  priority: number;
  condition_json: Record<string, unknown>;
  template_id: UUID | null;
  asset_id: UUID | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CampaignLead {
  id: UUID;
  campaign_id: UUID;
  lead_id: UUID;
  status: CampaignLeadStatus;
  created_at: string;
  updated_at: string;
}

export interface EmailQueueItem {
  id: UUID;
  campaign_id: UUID;
  lead_id: UUID;
  email_account_id: UUID;
  ai_account_id: UUID | null;
  template_id: UUID | null;
  asset_id: UUID | null;
  sequence_number: number;
  subject: string;
  body: string;
  scheduled_at: string;
  status: QueueStatus;
  attempt_count: number;
  last_error: string | null;
  sent_at: string | null;
  provider_message_id: string | null;
  thread_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Email {
  id: UUID;
  campaign_id: UUID | null;
  lead_id: UUID;
  email_account_id: UUID;
  recipient_email: string;
  recipient_name: string | null;
  sequence_number: number;
  provider_message_id: string | null;
  thread_id: string | null;
  subject: string;
  body: string;
  sent_at: string;
  status: EmailStatus;
  created_at: string;
}

export interface EmailEvent {
  id: UUID;
  email_id: UUID;
  event_type: string;
  event_timestamp: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Reply {
  id: UUID;
  lead_id: UUID;
  email_id: UUID | null;
  provider_message_id: string | null;
  thread_id: string | null;
  content: string | null;
  classification: ReplyClassification;
  confidence: number | null;
  received_at: string;
  created_at: string;
}

export interface Followup {
  id: UUID;
  campaign_id: UUID;
  lead_id: UUID;
  email_account_id: UUID;
  ai_account_id: UUID | null;
  sequence: number;
  scheduled_at: string;
  status: FollowupStatus;
  sent_at: string | null;
  failure_reason: string | null;
  subject: string | null;
  body: string | null;
  template_id: UUID | null;
  asset_id: UUID | null;
  created_at: string;
  updated_at: string;
}

export interface OutreachJob {
  id: UUID;
  user_id: UUID;
  email_account_id: UUID;
  ai_account_id: UUID | null;
  campaign_id: UUID;
  status: OutreachJobStatus;
  total: number;
  processed: number;
  failed: number;
  remaining: number;
  started_at: string | null;
  completed_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityLogEntry {
  id: UUID;
  user_id: UUID | null;
  event_type: string;
  entity_type: string | null;
  entity_id: UUID | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Setting {
  key: string;
  value: Record<string, unknown>;
  updated_at: string;
}

// =============================================================================
// WhatsApp Bot (Phase 1) - isolated from email outreach
// =============================================================================
export type WhatsAppDirection = "inbound" | "outbound";
export type WhatsAppSenderType = "customer" | "ai" | "human" | "system";
export type WhatsAppConversationStatus = "active" | "archived";

export interface WhatsAppSettings {
  id: UUID;
  user_id: UUID;
  phone_number_id: string | null;
  business_account_id: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppPrompt {
  id: UUID;
  user_id: UUID;
  prompt: string;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppConversation {
  id: UUID;
  user_id: UUID;
  wa_id: string;
  contact_name: string | null;
  contact_avatar: string | null;
  human_handoff: boolean;
  /** Last time a human agent replied from the mobile WhatsApp Business App (Coexistence). */
  last_human_reply_at: string | null;
  status: WhatsAppConversationStatus;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  typebot_session_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppMessage {
  id: UUID;
  conversation_id: UUID;
  user_id: UUID;
  provider_message_id: string | null;
  direction: WhatsAppDirection;
  sender_type: WhatsAppSenderType;
  message_type: string;
  body: string | null;
  status: string;
  message_timestamp: string;
  metadata: Record<string, unknown>;
  created_at: string;
}
