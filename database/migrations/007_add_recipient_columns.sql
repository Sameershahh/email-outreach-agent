-- Migration 007: Add recipient metadata to emails table
-- Adds recipient_email and recipient_name for display in Sent Emails tab

ALTER TABLE emails ADD COLUMN IF NOT EXISTS recipient_email TEXT;
ALTER TABLE emails ADD COLUMN IF NOT EXISTS recipient_name TEXT;

-- Backfill existing records from leads table
UPDATE emails
SET
  recipient_email = COALESCE(emails.recipient_email, leads.email),
  recipient_name = COALESCE(emails.recipient_name, CONCAT(leads.first_name, ' ', leads.last_name), leads.name)
FROM leads
WHERE emails.lead_id = leads.id
  AND emails.recipient_email IS NULL;
