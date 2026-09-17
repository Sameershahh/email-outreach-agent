import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  const brokenIds = [
    "421cdc81-3925-44cd-8a7c-bc6052b1bec7",
    "9c545ba4-c429-4212-8331-aba0f02fc0f9",
    "8002856d-139e-4e35-b775-04e1e8554ced",
  ];

  // 1. Remove references from campaigns
  console.log("1. Removing broken asset IDs from campaigns...");
  const { data: campaigns } = await supabase
    .from("campaigns")
    .select("id, attached_asset_ids");

  for (const c of campaigns || []) {
    const ids = (c.attached_asset_ids || []) as string[];
    const cleaned = ids.filter((id) => !brokenIds.includes(id));
    if (cleaned.length !== ids.length) {
      const { error } = await supabase
        .from("campaigns")
        .update({ attached_asset_ids: cleaned })
        .eq("id", c.id);
      if (error) {
        console.error(`  Failed to update campaign ${c.id}:`, error.message);
      } else {
        console.log(`  Campaign ${c.id}: removed ${ids.length - cleaned.length} broken ref(s)`);
      }
    }
  }

  // 2. Delete the broken assets
  console.log("\n2. Deleting broken assets...");
  const { error } = await supabase
    .from("assets")
    .delete()
    .in("id", brokenIds);

  if (error) {
    console.error("  Delete error:", error.message);
  } else {
    console.log("  Deleted 3 broken assets");
  }

  // 3. Verify
  console.log("\n3. Verification...");
  const { data: remaining } = await supabase
    .from("assets")
    .select("id, name, storage_path");

  console.log(`  Remaining assets: ${remaining?.length || 0}`);
  for (const a of remaining || []) {
    const status = !a.storage_path || a.storage_path.startsWith("local/") ? "BROKEN" : "OK";
    console.log(`    [${status}] ${a.name} — ${a.storage_path}`);
  }
}

main().catch(console.error);
