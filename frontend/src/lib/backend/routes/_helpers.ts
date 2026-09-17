import { Response } from "express";

const SENSITIVE_FIELDS = new Set([
  "oauth_credentials_encrypted",
  "api_key_encrypted",
  "refresh_token",
  "access_token",
]);

export function stripSensitive(obj: any): any {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(stripSensitive);
  const cleaned: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_FIELDS.has(key)) continue;
    cleaned[key] = value;
  }
  return cleaned;
}

export function handleDbError(error: any, res: Response, context: string): boolean {
  if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
    res.json({ success: true, data: [], note: "Supabase not configured — add real keys to .env" });
    return true;
  }
  console.error(`${context} error:`, error?.message || error);
  res.status(500).json({ success: false, message: `${context} failed.` });
  return false;
}
