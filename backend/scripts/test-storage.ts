import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log("=== Supabase Storage Audit ===\n");

  // 1. List buckets
  console.log("1. Listing buckets...");
  const { data: buckets, error: bucketErr } = await supabase.storage.listBuckets();
  if (bucketErr) {
    console.error("  ERROR listing buckets:", bucketErr.message);
  } else {
    console.log("  Buckets:", buckets?.map((b) => b.name).join(", ") || "(none)");
    const emailAssets = buckets?.find((b) => b.name === "email-assets");
    if (emailAssets) {
      console.log("  email-assets found:", JSON.stringify(emailAssets, null, 2));
    } else {
      console.log("  [PROBLEM] email-assets bucket DOES NOT EXIST");
    }
  }

  // 2. Try to create bucket if missing
  if (!buckets?.find((b) => b.name === "email-assets")) {
    console.log("\n2. Creating email-assets bucket...");
    const { error: createErr } = await supabase.storage.createBucket("email-assets", {
      public: false,
      fileSizeLimit: 25 * 1024 * 1024,
      allowedMimeTypes: [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/plain",
        "image/png",
        "image/jpeg",
      ],
    });
    if (createErr) {
      console.error("  CREATE ERROR:", createErr.message);
    } else {
      console.log("  Bucket created successfully");
    }
  }

  // 3. Test upload
  console.log("\n3. Testing upload...");
  const testContent = Buffer.from("Hello, this is a test file.");
  const testPath = `00000000-0000-0000-0000-000000000000/${Date.now()}_test.txt`;

  const { data: uploadData, error: uploadErr } = await supabase.storage
    .from("email-assets")
    .upload(testPath, testContent, { contentType: "text/plain", upsert: false });

  if (uploadErr) {
    console.error("  UPLOAD ERROR:", uploadErr.message);
  } else {
    console.log("  Upload OK, path:", uploadData?.path);

    // 4. Test download
    console.log("\n4. Testing download...");
    const { data: dlData, error: dlErr } = await supabase.storage
      .from("email-assets")
      .download(testPath);

    if (dlErr) {
      console.error("  DOWNLOAD ERROR:", dlErr.message);
    } else {
      const text = await dlData.text();
      console.log("  Download OK, content:", text);
    }

    // 5. Clean up
    console.log("\n5. Cleaning up test file...");
    await supabase.storage.from("email-assets").remove([testPath]);
    console.log("  Done");
  }

  // 6. List files in bucket
  console.log("\n6. Listing files in email-assets...");
  const { data: files, error: listErr } = await supabase.storage.from("email-assets").list("", { limit: 10 });
  if (listErr) {
    console.error("  LIST ERROR:", listErr.message);
  } else {
    console.log("  Files:", files?.map((f) => f.name).join(", ") || "(empty)");
  }
}

main().catch(console.error);
