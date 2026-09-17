const { createClient } = require("@supabase/supabase-js");
require("dotenv").config({ path: ".env" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key || url.includes("placeholder")) {
  console.error("Supabase not configured");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const projectRef = url.match(/https?:\/\/([^.]+)\.supabase/)?.[1];
console.log("Project ref:", projectRef);

async function run() {
  // Try to get existing functions
  console.log("Checking existing functions...");
  const { data: fns, error: fnErr } = await supabase
    .from("information_schema.routines")
    .select("routine_name")
    .eq("routine_schema", "public")
    .limit(20);
  
  if (fnErr) {
    console.log("Could not query routines:", fnErr.message);
  } else {
    console.log("Existing functions:", fns?.map(f => f.routine_name));
  }

  // Try direct postgres connection with correct host format
  const pgHost = `db.${projectRef}.supabase.co`;
  const pgConnStr = `postgresql://postgres:${encodeURIComponent(key)}@${pgHost}:5432/postgres`;
  
  console.log("\nTrying direct postgres at:", pgHost);
  
  try {
    const { Client } = require("pg");
    const client = new Client({
      connectionString: pgConnStr,
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();
    console.log("Connected to postgres!");
    
    // Create exec_sql function
    await client.query(`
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
    `);
    console.log("exec_sql function created");
    
    // Run migrations
    const statements = [
      "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS custom_prompt TEXT",
      "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_keywords TEXT[] DEFAULT '{}'::text[]",
      "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS attached_asset_ids JSONB DEFAULT '[]'::jsonb",
      "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS daily_limit INT DEFAULT 10",
      "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS follow_up_days INT DEFAULT 3",
      "ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS max_follow_ups INT DEFAULT 2",
    ];
    
    for (const stmt of statements) {
      try {
        await client.query(stmt);
        console.log("OK:", stmt.substring(0, 60));
      } catch (e) {
        console.error("FAILED:", stmt.substring(0, 60), "-", e.message);
      }
    }
    
    // Verify
    const result = await client.query(`
      SELECT column_name, data_type, column_default 
      FROM information_schema.columns 
      WHERE table_name = 'campaigns' 
      AND column_name IN ('custom_prompt', 'target_keywords', 'attached_asset_ids', 'daily_limit', 'follow_up_days', 'max_follow_ups')
      ORDER BY column_name
    `);
    console.log("\n=== Campaigns Schema Verification ===");
    result.rows.forEach(r => {
      console.log(`  ${r.column_name}: ${r.data_type} (default: ${r.column_default || 'none'})`);
    });
    
    await client.end();
  } catch (pgErr) {
    console.error("Postgres connection failed:", pgErr.message);
    console.log("\nPlease run this SQL in Supabase SQL Editor:");
    console.log(`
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

ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS custom_prompt TEXT;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS target_keywords TEXT[] DEFAULT '{}'::text[];
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS attached_asset_ids JSONB DEFAULT '[]'::jsonb;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS daily_limit INT DEFAULT 10;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS follow_up_days INT DEFAULT 3;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS max_follow_ups INT DEFAULT 2;
    `);
  }
}

run().catch((e) => console.error(e));
