-- =============================================================================
-- Migration 015: WhatsApp Bot (Phase 1)
-- Adds isolated WhatsApp structures for the new WhatsApp Bot module.
-- This migration is purely additive: it does NOT modify any existing
-- email-outreach tables (users, leads, campaigns, emails, followups, etc.).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- whatsapp_settings
-- Non-secret configuration / connection status for the WhatsApp number.
-- Secrets (access token, app secret, verify token) live in env vars / Vercel
-- env and are NEVER persisted or exposed to the frontend.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS whatsapp_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  phone_number_id TEXT,
  business_account_id TEXT,
  status TEXT NOT NULL DEFAULT 'disconnected',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

-- -----------------------------------------------------------------------------
-- whatsapp_conversations
-- A conversation per WhatsApp customer (wa_id), scoped to the owning user.
-- human_handoff: when TRUE the bot must NOT respond (human handles the chat).
-- typebot_session_id: persisted Typebot chat session for continuing a flow.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS whatsapp_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wa_id TEXT NOT NULL,
  contact_name TEXT,
  contact_avatar TEXT,
  human_handoff BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active',
  last_message TEXT,
  last_message_at TIMESTAMPTZ,
  unread_count INTEGER NOT NULL DEFAULT 0,
  typebot_session_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, wa_id)
);

-- -----------------------------------------------------------------------------
-- whatsapp_messages
-- Immutable-ish log of every inbound and outbound WhatsApp message.
-- provider_message_id is Meta's message id and is used as the idempotency key
-- so that duplicate webhook deliveries never create duplicate messages/replies.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES whatsapp_conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_message_id TEXT,
  direction TEXT NOT NULL DEFAULT 'inbound' CHECK (direction IN ('inbound', 'outbound')),
  sender_type TEXT NOT NULL DEFAULT 'system' CHECK (sender_type IN ('customer', 'ai', 'human', 'system')),
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'video', 'audio', 'document', 'location', 'contacts', 'sticker', 'reaction', 'unknown')),
  body TEXT,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'sent', 'failed', 'ignored')),
  message_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for dashboard listing and message retrieval
CREATE INDEX IF NOT EXISTS idx_whatsapp_conversations_user ON whatsapp_conversations(user_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_conversation ON whatsapp_messages(conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_user ON whatsapp_messages(user_id, created_at DESC);

-- Unique partial index used for webhook idempotency (Meta message id)
CREATE UNIQUE INDEX IF NOT EXISTS idx_whatsapp_messages_provider ON whatsapp_messages(provider_message_id) WHERE provider_message_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- Row Level Security (follows the pattern in 004_rls_policies.sql)
-- The backend uses the Supabase service-role client, which bypasses RLS.
-- Policies below mirror the existing tables' conventions.
-- -----------------------------------------------------------------------------
ALTER TABLE whatsapp_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY service_role_all_whatsapp_settings ON whatsapp_settings FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_whatsapp_conversations ON whatsapp_conversations FOR ALL
  USING (auth.role() = 'service_role');
CREATE POLICY service_role_all_whatsapp_messages ON whatsapp_messages FOR ALL
  USING (auth.role() = 'service_role');