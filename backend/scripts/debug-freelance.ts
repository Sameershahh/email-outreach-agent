import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(process.cwd(), ".env") });
import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

async function main() {
  // Check if engagement_type column exists by selecting it directly
  console.log("=== CHECKING IF engagement_type COLUMN EXISTS ===\n");

  // Try to select engagement_type from leads
  const { data: leadTest, error: leadErr } = await sb.from("leads").select("id, engagement_type").limit(1);
  if (leadErr) {
    console.log("LEADS.engagement_type: DOES NOT EXIST");
    console.log(`  Error: ${leadErr.message}`);
  } else {
    console.log("LEADS.engagement_type: EXISTS");
    console.log(`  Sample: ${JSON.stringify(leadTest?.[0])}`);
  }

  // Try to select engagement_type from campaigns
  const { data: campTest, error: campErr } = await sb.from("campaigns").select("id, engagement_type").limit(1);
  if (campErr) {
    console.log("CAMPAIGNS.engagement_type: DOES NOT EXIST");
    console.log(`  Error: ${campErr.message}`);
  } else {
    console.log("CAMPAIGNS.engagement_type: EXISTS");
    console.log(`  Sample: ${JSON.stringify(campTest?.[0])}`);
  }

  // Check the "ML Engineer" campaign specifically
  console.log("\n=== ML ENGINEER CAMPAIGN DETAILS ===");
  const { data: mlCamp } = await sb.from("campaigns").select("*").eq("name", "ML Engineer").single();
  if (mlCamp) {
    console.log(`  id: ${mlCamp.id}`);
    console.log(`  status: ${mlCamp.status}`);
    console.log(`  engagement_type: ${mlCamp.engagement_type}`);
    console.log(`  target_roles: ${JSON.stringify(mlCamp.target_roles)}`);
    console.log(`  target_job_types: ${JSON.stringify(mlCamp.target_job_types)}`);
    console.log(`  followup_enabled: ${mlCamp.followup_enabled}`);
  }

  // Check what roles the freelance leads have
  console.log("\n=== FREELANCE LEAD ROLES ===");
  const { data: freelanceLeads } = await sb.from("leads").select("email, role, engagement_type").eq("engagement_type", "freelance");
  const roles = new Map<string, number>();
  for (const l of freelanceLeads || []) {
    const role = l.role || "(no role)";
    roles.set(role, (roles.get(role) || 0) + 1);
  }
  for (const [role, count] of roles) {
    console.log(`  ${role}: ${count}`);
  }

  // Check if any freelance lead matches "MLOps Engineer"
  console.log("\n=== MATCHING TEST: 'MLOps Engineer' ===");
  const normalize = (s: string) => (s || "").toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
  const targetRole = "MLOps Engineer";
  for (const l of freelanceLeads || []) {
    const leadRole = normalize(l.role || "");
    const match = leadRole.includes(normalize(targetRole));
    if (match) {
      console.log(`  MATCH: ${l.email} (${l.role})`);
    }
  }
  console.log("  (no matches means no freelance lead has this role)");

  // Check what the "MlOps ENgineer Freelance" campaign targeted
  console.log("\n=== MlOps ENgineer Freelance CAMPAIGN ===");
  const { data: mlopsCamp } = await sb.from("campaigns").select("*").eq("name", "MlOps ENgineer Freelance").single();
  if (mlopsCamp) {
    console.log(`  id: ${mlopsCamp.id}`);
    console.log(`  status: ${mlopsCamp.status}`);
    console.log(`  engagement_type: ${mlopsCamp.engagement_type}`);
    console.log(`  target_roles: ${JSON.stringify(mlopsCamp.target_roles)}`);
  }

  // Check sent emails for this campaign
  const { data: sentEmails } = await sb.from("emails").select("id, recipient_email, status, subject").eq("campaign_id", mlopsCamp?.id || "none");
  console.log(`  Emails sent: ${(sentEmails || []).length}`);
  for (const e of sentEmails || []) {
    console.log(`    ${e.recipient_email} | ${e.status}`);
  }
}

main().catch(console.error);
