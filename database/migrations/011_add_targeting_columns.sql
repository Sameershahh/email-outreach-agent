-- Migration 011: Add target_roles and target_job_types columns to campaigns
-- These are needed for the edit campaign form to persist targeting criteria

-- Create exec_sql helper (needed for auto-migration on startup)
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

-- Add target_roles column (text array for role-based targeting)
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_roles TEXT[] DEFAULT '{}'::text[];

-- Add target_job_types column (text array for job type targeting)
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_job_types TEXT[] DEFAULT '{}'::text[];

-- Verify
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'campaigns'
AND column_name IN ('target_roles', 'target_job_types')
ORDER BY column_name;
