import "dotenv/config";
import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
console.log("Key starts with:", apiKey?.substring(0, 6));
console.log("Key length:", apiKey?.length);

const genAI = new GoogleGenerativeAI(apiKey!);

async function testGenerate(modelName: string): Promise<boolean> {
  try {
    const model = genAI.getGenerativeModel({ model: modelName });
    const result = await model.generateContent("Say hello in exactly 3 words");
    console.log(`[OK] ${modelName}: "${result.response.text()}"`);
    return true;
  } catch (e: any) {
    const msg = e.message?.substring(0, 200);
    console.log(`[FAIL] ${modelName}: ${msg}`);
    return false;
  }
}

async function testEmailJSON(modelName: string): Promise<boolean> {
  try {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: { responseMimeType: "application/json" },
    });
    const prompt = `Generate a cold outreach email as JSON. Return ONLY valid JSON, no markdown, no explanation.

LEAD: Usama Chen, Shopify Developer at OrderFlow Commerce
TEMPLATE Subject: Partnership Opportunity
TEMPLATE Body: Hi there, I wanted to reach out about a potential collaboration.

Return JSON:
{"subject": "a subject line", "body": "a complete email body with greeting, content, and sign-off"}`;

    const result = await model.generateContent(prompt);
    const raw = result.response.text();
    const parsed = JSON.parse(raw);
    console.log(`[OK] ${modelName} EMAIL JSON:`);
    console.log(`  subject: "${parsed.subject}"`);
    console.log(`  body length: ${parsed.body?.length}`);
    console.log(`  body preview: "${parsed.body?.substring(0, 150)}..."`);
    return true;
  } catch (e: any) {
    console.log(`[FAIL] ${modelName} EMAIL JSON: ${e.message?.substring(0, 200)}`);
    return false;
  }
}

async function main() {
  console.log("\n=== Phase 1: Basic connectivity ===");
  const models = [
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-flash-lite-latest",
  ];

  let working = "";
  for (const m of models) {
    const ok = await testGenerate(m);
    if (ok && !working) working = m;
  }

  if (!working) {
    console.log("\n[CRITICAL] No models work with this API key.");
    return;
  }

  console.log(`\n=== Phase 2: Email JSON generation with ${working} ===`);
  await testEmailJSON(working);
}

main().catch(console.error);
