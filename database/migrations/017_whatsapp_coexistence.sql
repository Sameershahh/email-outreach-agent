-- =============================================================================
-- Migration 017: WhatsApp Coexistence Mode
-- Tracks when a human agent last replied from the mobile WhatsApp Business App
-- (smb_message_echoes), so the AI can auto-pause for a short window after a
-- manual phone reply and then resume without a manual toggle.
-- Purely additive - no existing columns/tables are modified.
-- =============================================================================

ALTER TABLE whatsapp_conversations
  ADD COLUMN IF NOT EXISTS last_human_reply_at TIMESTAMPTZ;