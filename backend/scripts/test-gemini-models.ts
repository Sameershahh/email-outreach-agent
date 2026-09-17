import "dotenv/config";
import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GEMINI_API_KEY;
console.log("API Key exists:", !!apiKey);
console.log("API Key length:", apiKey?.length);

const genAI = new GoogleGenerativeAI(apiKey!);

const models = [
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-1.5-flash-002",
  "gemini-1.5-pro-002",
  "gemini-1.5-flash",
];

async function testModel(modelName: string) {
  try {
    const model = genAI.getGenerativeModel({ model: modelName });
    const result = await model.generateContent("Say hello in 5 words or less");
    console.log(`[OK] ${modelName}: ${result.response.text()}`);
    return true;
  } catch (e: any) {
    console.log(`[FAIL] ${modelName}: ${e.message?.substring(0, 150)}`);
    return false;
  }
}

async function testEmailGeneration(modelName: string) {
  try {
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: { responseMimeType: "application/json" },
    });
    const prompt = `Generate a cold outreach email as JSON. Return ONLY valid JSON, no markdown.

LEAD: Usama Chen, Shopify Developer at OrderFlow Commerce
TEMPLATE: Subject: Partnership Opportunity | Body: Hi {{name}}, reaching out about...

Return JSON:
{"subject": "subject line", "body": "email body with greeting, content, and sign-off"}`;

    const result = await model.generateContent(prompt);
    const raw = result.response.text();
    console.log(`[OK] ${modelName} email generation:`);
    console.log(raw.substring(0, 300));
    const parsed = JSON.parse(raw);
    console.log(`subject length: ${parsed.subject?.length}, body length: ${parsed.body?.length}`);
    return true;
  } catch (e: any) {
    console.log(`[FAIL] ${modelName} email gen: ${e.message?.substring(0, 200)}`);
    return false;
  }
}

async function main() {
  console.log("\n=== Testing Model Availability ===");
  let workingModel = "";
  for (const m of models) {
    const ok = await testModel(m);
    if (ok && !workingModel) workingModel = m;
  }

  if (workingModel) {
    console.log(`\n=== Testing Email Generation with ${workingModel} ===`);
    await testEmailGeneration(workingModel);
  } else {
    console.log("\n[CRITICAL] No models working!");
  }
}

main().catch(console.error);
