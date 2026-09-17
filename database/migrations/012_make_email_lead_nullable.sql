-- Migration: Make emails.lead_id nullable so sent emails persist after lead deletion
-- Sent emails are historical records and should be independent of lead data

ALTER TABLE emails ALTER COLUMN lead_id DROP NOT NULL;
