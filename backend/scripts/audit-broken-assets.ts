import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  // Broken asset IDs
  const brokenIds = [
    "421cdc81-3925-44cd-8a7c-bc6052b1bec7",
    "9c545ba4-c429-4212-8331-aba0f02fc0f9",
    "8002856d-139e-4e35-b775-04e1e8554ced",
  ];

  console.log("=== Campaigns Using Broken Assets ===\n");

  const { data: campaigns } = await supabase
    .from("campaigns")
    .select("id, name, status, email_account_id, default_asset_id, attached_asset_ids");

  for (const c of campaigns || []) {
    const uses = brokenIds.includes(c.default_asset_id) ||
      (c.attached_asset_ids || []).some((id: string) => brokenIds.includes(id));
    if (uses) {
      console.log(`  [${c.status}] ${c.name} (ID: ${c.id})`);
      console.log(`    email_account_id: ${c.email_account_id}`);
      console.log(`    default_asset_id: ${c.default_asset_id}`);
      console.log(`    attached_asset_ids: ${JSON.stringify(c.attached_asset_ids)}`);
      console.log();
    }
  }

  // Check for duplicate assets (same name)
  console.log("=== Duplicate Assets (same name, multiple broken) ===\n");
  console.log("Recommendation: Delete duplicates, re-upload once, link to campaigns.");
}

main().catch(console.error);
