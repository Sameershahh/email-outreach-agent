-- Migration: Add campaign fields
-- Run this in Supabase SQL Editor

-- 1. Create exec_sql helper function (needed for future migrations)
CREATE OR REPLACE FUNCTION exec_sql(query TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  EXECUTE query;
  RETURN '{"success": true}'::jsonb;
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('error', SQLERRM);
END;
$$;

-- 2. Add new columns to campaigns table
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS custom_prompt TEXT;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_keywords TEXT[] DEFAULT '{}'::text[];
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS attached_asset_ids JSONB DEFAULT '[]'::jsonb;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS daily_limit INT DEFAULT 10;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS follow_up_days INT DEFAULT 3;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS max_follow_ups INT DEFAULT 2;

-- 3. Verify
SELECT column_name, data_type, column_default 
FROM information_schema.columns 
WHERE table_name = 'campaigns' 
AND column_name IN ('custom_prompt', 'target_keywords', 'attached_asset_ids', 'daily_limit', 'follow_up_days', 'max_follow_ups')
ORDER BY column_name;
