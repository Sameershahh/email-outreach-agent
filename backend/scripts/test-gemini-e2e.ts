import "dotenv/config";
import { GeminiProvider } from "../ai/gemini";

const apiKey = process.env.GEMINI_API_KEY!;
console.log("API Key:", apiKey.substring(0, 8) + "...");
console.log("Model: gemini-3.5-flash-lite\n");

const gemini = new GeminiProvider(apiKey);

async function testFullEmailGeneration() {
  console.log("=== TEST 1: Basic email generation ===");
  const result1 = await gemini.generateEmail({
    lead: {
      email: "usama.chen21@example.com",
      name: "Usama Chen",
      company: "OrderFlow Commerce",
      role: "Shopify Developer",
      job_url: "https://example.com/job/123",
    },
    classification: {
      opportunity_type: "general_outreach",
      category: "web_development",
      confidence: 0.8,
      reason: "Shopify developer matching target keywords",
    },
    template: {
      subject: "Shopify Partnership Opportunity",
      body: "Hi {{name}}, I wanted to reach out about a Shopify partnership.",
    },
    custom_prompt: "use emojis in the email",
  });

  console.log("Subject:", result1.subject);
  console.log("Body length:", result1.body?.length);
  console.log("Body preview:", result1.body?.substring(0, 300));
  console.log("PASS:", result1.subject?.length > 0 && result1.body?.length > 20 ? "YES" : "NO");
}

async function testWithAsset() {
  console.log("\n=== TEST 2: Email generation with asset content ===");
  const result2 = await gemini.generateEmail({
    lead: {
      email: "urwa.osei46@example.com",
      name: "Urwa Osei",
      company: "DataMesh Systems",
      role: "Shopify Developer",
    },
    classification: {
      opportunity_type: "general_outreach",
      category: "web_development",
      confidence: 0.7,
      reason: "Shopify developer",
    },
    template: {
      subject: "Collaboration Opportunity",
      body: "Hi {{name}}, I noticed your Shopify expertise.",
    },
    asset: {
      name: "Resume.pdf",
      content: "Usama Chen - Senior Shopify Developer with 5+ years experience in Liquid, Polaris, and Shopify Plus migrations. Built 20+ custom themes.",
    },
  });

  console.log("Subject:", result2.subject);
  console.log("Body length:", result2.body?.length);
  console.log("Body contains asset info:", result2.body?.toLowerCase().includes("shopify") ? "YES" : "NO");
  console.log("PASS:", result2.subject?.length > 0 && result2.body?.length > 20 ? "YES" : "NO");
}

async function testFollowUp() {
  console.log("\n=== TEST 3: Follow-up email generation ===");
  const result3 = await gemini.generateEmail({
    lead: {
      email: "usama.chen21@example.com",
      name: "Usama Chen",
      company: "OrderFlow Commerce",
      role: "Shopify Developer",
    },
    classification: {
      opportunity_type: "general_outreach",
      category: "web_development",
      confidence: 0.8,
      reason: "follow-up",
    },
    template: {
      subject: "Following up - Shopify Partnership",
      body: "Hi {{name}}, following up on my previous email.",
    },
    is_followup: true,
    original_subject: "Shopify Partnership Opportunity",
    original_body: "Hi Usama, I wanted to reach out about a Shopify partnership.",
    followup_sequence: 2,
  });

  console.log("Subject:", result3.subject);
  console.log("Body length:", result3.body?.length);
  console.log("Body is follow-up:", result3.body?.toLowerCase().includes("follow") ? "YES" : "NO");
  console.log("PASS:", result3.subject?.length > 0 && result3.body?.length > 20 ? "YES" : "NO");
}

async function testNoName() {
  console.log("\n=== TEST 4: Email generation with NO name (uses email fallback) ===");
  const result4 = await gemini.generateEmail({
    lead: {
      email: "test.user@company.com",
      name: null,
      company: "TechCorp",
      role: "Full-Stack Developer",
    },
    classification: {
      opportunity_type: "general_outreach",
      category: "web_development",
      confidence: 0.5,
      reason: "general outreach",
    },
    template: {
      subject: "Quick Question",
      body: "Hi there, wanted to ask about a role.",
    },
  });

  console.log("Subject:", result4.subject);
  console.log("Body length:", result4.body?.length);
  console.log("Body uses name:", result4.body?.includes("test.user") ? "YES (email prefix)" : "checking...");
  console.log("PASS:", result4.subject?.length > 0 && result4.body?.length > 20 ? "YES" : "NO");
}

async function main() {
  try {
    await testFullEmailGeneration();
    await testWithAsset();
    await testFollowUp();
    await testNoName();
    console.log("\n=== ALL TESTS COMPLETE ===");
  } catch (err: any) {
    console.error("\n[TEST FAILED]:", err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

main();
