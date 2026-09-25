/**
 * Typebot integration (Phase 1).
 * The backend drives a Typebot flow via its public REST API:
 *   startChat  -> POST {TYPEBOT_API_URL}/api/v1/typebots/{typebotId}/startChat
 *   continueChat -> POST {TYPEBOT_API_URL}/api/v1/sessions/{sessionId}/continueChat
 * Kept isolated from the email agent's Gemini/Groq provider.
 */
import { getWhatsAppEnv } from "../env";
import type { TypebotMessage } from "./types";

export interface TypebotRunResult {
  ok: boolean;
  sessionId?: string | null;
  texts: string[];
  error?: string;
}

interface TypebotStartResponse {
  sessionId?: string;
  resultId?: string;
  messages?: TypebotMessage[];
}

interface TypebotContinueResponse {
  messages?: TypebotMessage[];
}

function extractTexts(messages: TypebotMessage[] | undefined): string[] {
  if (!Array.isArray(messages)) return [];
  const texts: string[] = [];
  for (const msg of messages) {
    if (msg.type !== "text") continue;
    const value = extractTextContent(msg);
    if (value && String(value).trim()) texts.push(String(value));
  }
  return texts;
}

/**
 * Extracts plain text from a Typebot text message, handling the v2 (richText)
 * and markdown content shapes as well as the legacy `text` string field.
 */
function extractTextContent(msg: TypebotMessage): string | null {
  if (typeof msg.text === "string" && msg.text.trim()) return msg.text;
  const content = msg.content;
  if (typeof content === "string" && content.trim()) return content;
  if (content && typeof content === "object") {
    const c = content as { type?: string; markdown?: string; richText?: any[] };
    if (typeof c.markdown === "string" && c.markdown.trim()) return c.markdown;
    if (Array.isArray(c.richText)) {
      const out: string[] = [];
      collectRichTextTexts(c.richText, out);
      const joined = out.join(" ").trim();
      if (joined) return joined;
    }
  }
  return null;
}

function collectRichTextTexts(nodes: any[], out: string[]): void {
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    if (typeof node.text === "string" && node.text.trim()) out.push(node.text);
    // A "p"/"h"/"ul"/... block nests its content under "children".
    collectRichTextTexts(Array.isArray(node.children) ? node.children : [], out);
  }
}

async function postJson(url: string, body: Record<string, unknown>): Promise<{ data?: any; error?: string }> {
  try {
    const { typebotApiToken } = getWhatsAppEnv();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    // Optional: some setup routes (e.g. /preview/startChat) or private
    // workspaces require an API token (Settings & Members > My account > API tokens).
    if (typebotApiToken) headers["Authorization"] = `Bearer ${typebotApiToken}`;

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => null);
    if (!response.ok) {
      // Surface the Typebot-provided message (e.g. "Typebot not found") for easier debugging.
      const detail = json && typeof json === "object" && (json as any).message
        ? ` (${(json as any).message})`
        : "";
      return { error: `Typebot request failed (HTTP ${response.status})${detail}` };
    }
    return { data: json };
  } catch (err: any) {
    console.error("[WHATSAPP] Typebot request exception:", err?.message || "Unknown error");
    return { error: "Typebot request exception" };
  }
}

/**
 * Starts a Typebot chat session for a conversation. Returns the session id and
 * the opening messages Typebot wants to send.
 * The current system prompt is prefilled into the flow's "system_prompt"
 * variable so every NEW conversation has it even before the flow's prompt
 * webhook node runs (that node refreshes it again on each message).
 */
export async function startTypebotSession(systemPrompt?: string): Promise<TypebotRunResult> {
  const { typebotApiUrl, typebotId, typebotStartRef, typebotApiToken } = getWhatsAppEnv();
  if (!typebotApiUrl || !typebotId) {
    return { ok: false, sessionId: null, texts: [], error: "Typebot not configured in environment" };
  }

  // With an API token we use the authenticated "preview" route, which accepts
  // the internal typebot id and runs the latest draft. Without a token we hit
  // the public chat route, which needs the typebot's publicId and public access.
  const endpoint = typebotApiToken
    ? `/api/v1/typebots/${typebotId}/preview/startChat`
    : `/api/v1/typebots/${typebotId}/startChat`;
  const url = `${typebotApiUrl}${endpoint}`;
  const { data, error } = await postJson(url, {
    isOnlyRegistering: false,
    textBubbleContentFormat: "markdown",
    ...(typebotStartRef ? { startRef: typebotStartRef } : {}),
    prefilledVariables: systemPrompt ? { system_prompt: systemPrompt } : {},
  });

  if (error || !data) {
    return { ok: false, sessionId: null, texts: [], error: error || "Typebot did not respond" };
  }

  const raw = data as TypebotStartResponse;
  const sessionId = (raw.sessionId || raw.resultId || null) as string | null;
  return { ok: true, sessionId, texts: extractTexts(raw.messages) };
}

/**
 * Sends the customer's message into an existing Typebot chat session and
 * returns the bot's reply texts.
 */
export async function continueTypebotSession(sessionId: string, userMessage: string): Promise<TypebotRunResult> {
  const { typebotApiUrl } = getWhatsAppEnv();
  if (!typebotApiUrl || !sessionId || !userMessage) {
    return { ok: false, sessionId, texts: [], error: "Typebot session or message missing" };
  }

  const url = `${typebotApiUrl}/api/v1/sessions/${sessionId}/continueChat`;
  const { data, error } = await postJson(url, { message: userMessage, textBubbleContentFormat: "markdown" });

  if (error || !data) {
    return { ok: false, sessionId, texts: [], error: error || "Typebot did not respond" };
  }

  const raw = data as TypebotContinueResponse;
  return { ok: true, sessionId, texts: extractTexts(raw.messages) };
}