-- =============================================================================
-- Migration 016: WhatsApp Bot - system prompt storage
-- Adds a single-row-per-user table holding the editable bot system prompt.
-- The Typebot flow reads it via a webhook (GET /api/whatsapp/prompt ->
-- { data: { system_prompt } }) and uses it for every generated response.
-- Appends overwrite the ONE row (no history entries) so there is always
-- exactly one active prompt per user.
-- Additive: does NOT touch any existing email-outreach or whatsapp_* tables.
-- =============================================================================

CREATE TABLE IF NOT EXISTS whatsapp_prompts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

ALTER TABLE whatsapp_prompts ENABLE ROW LEVEL SECURITY;

CREATE POLICY service_role_all_whatsapp_prompts ON whatsapp_prompts FOR ALL
  USING (auth.role() = 'service_role');