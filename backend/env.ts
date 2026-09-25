/**
 * Environment variable validation and access helpers.
 * Grouped according to Section 61 of the specification.
 */

export interface EnvStatus {
  auth: { configured: boolean; missing: string[] };
  supabase: { configured: boolean; missing: string[] };
  google: { configured: boolean; missing: string[] };
  ai: { configured: boolean; missing: string[] };
  app: { configured: boolean; missing: string[] };
  groq: { configured: boolean; missing: string[] };
  whatsapp: { configured: boolean; missing: string[] };
}

export function checkEnvGroup(variables: Record<string, string | undefined>): {
  configured: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  for (const [key, val] of Object.entries(variables)) {
    if (!val || val.trim() === "" || val.includes("replace_with_")) {
      missing.push(key);
    }
  }
  return {
    configured: missing.length === 0,
    missing,
  };
}

export function getEnvStatus(): EnvStatus {
  return {
    auth: checkEnvGroup({
      DASHBOARD_USERNAME: process.env.DASHBOARD_USERNAME,
      DASHBOARD_PASSWORD: process.env.DASHBOARD_PASSWORD,
      JWT_SECRET: process.env.JWT_SECRET,
    }),
    supabase: checkEnvGroup({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    }),
    google: checkEnvGroup({
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
    }),
    ai: checkEnvGroup({
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    }),
    app: checkEnvGroup({
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    }),
    groq: checkEnvGroup({
      GROQ_API_KEY: process.env.GROQ_API_KEY,
    }),
    whatsapp: checkEnvGroup({
      WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
      WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET,
      WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN,
      WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
      WHATSAPP_BUSINESS_ACCOUNT_ID: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    }),
  };
}

export function getAuthEnv() {
  const username = process.env.DASHBOARD_USERNAME || "admin";
  const password = process.env.DASHBOARD_PASSWORD;
  const jwtSecret = process.env.JWT_SECRET;

  if (!password || !jwtSecret) {
    throw new Error("Missing required environment variables: DASHBOARD_PASSWORD, JWT_SECRET");
  }

  return {
    username,
    password,
    jwtSecret,
    isConfigured: true,
  };
}

export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  return {
    url: url || "",
    anonKey: anonKey || "",
    serviceRoleKey: serviceRoleKey || "",
    isConfigured: Boolean(url && (serviceRoleKey || anonKey)),
  };
}

export function getGoogleEnv() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  return {
    clientId: clientId || "",
    clientSecret: clientSecret || "",
    redirectUri: redirectUri || "",
    isConfigured: Boolean(clientId && clientSecret && redirectUri),
  };
}

export function getGeminiEnv() {
  const apiKey = process.env.GEMINI_API_KEY;
  return {
    apiKey: apiKey || "",
    isConfigured: Boolean(apiKey),
  };
}

export function getEncryptionKey(): string {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    console.error("[FATAL] ENCRYPTION_KEY environment variable is not set. OAuth tokens and API keys cannot be encrypted securely.");
    throw new Error("ENCRYPTION_KEY environment variable is required. Set a strong 32+ character random string in your .env file.");
  }
  if (key.length < 32) {
    throw new Error("ENCRYPTION_KEY must be at least 32 characters long for AES-256 security.");
  }
  return key;
}

export function getGroqEnv() {
  const apiKey = process.env.GROQ_API_KEY;
  return {
    apiKey: apiKey || "",
    isConfigured: Boolean(apiKey && apiKey.trim().length > 0),
  };
}

/**
 * WhatsApp Bot (Phase 1) configuration.
 * Secrets stay server-side only and are never exposed to the frontend.
 */
export function getWhatsAppEnv() {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || "";
  const appSecret = process.env.WHATSAPP_APP_SECRET || "";
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || "";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  const businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "";
  const typebotApiUrl = (process.env.TYPEBOT_API_URL || "").replace(/\/+$/, "");
  const typebotId = process.env.TYPEBOT_TYPEBOT_ID || "";
  const typebotStartRef = process.env.TYPEBOT_START_REF || "";
  // Accept both common variable names for the Typebot API token.
  const typebotApiToken = process.env.TYPEBOT_API_TOKEN || process.env.TYPEBOT_API_KEY || "";
  // Public webhook callback URL. For local testing this is a Cloudflare quick
  // tunnel URL; on a free Cloudflare Worker (or a deployed backend) it is that
  // public URL you paste into Meta's webhook configuration.
  const callbackUrl = (process.env.WHATSAPP_CALLBACK_URL || process.env.CLOUDFLARE_WEBHOOK_URL || "")
    .replace(/\/+$/, "");

  return {
    accessToken,
    appSecret,
    verifyToken,
    phoneNumberId,
    businessAccountId,
    typebotApiUrl,
    typebotId,
    typebotStartRef,
    typebotApiToken,
    callbackUrl,
    isSendConfigured: Boolean(accessToken && phoneNumberId),
    isWebhookConfigured: Boolean(appSecret && verifyToken),
    isTypebotConfigured: Boolean(typebotApiUrl && typebotId),
    isConfigured: Boolean(accessToken && appSecret && verifyToken && phoneNumberId && businessAccountId),
  };
}
