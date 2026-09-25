/**
 * WhatsApp Meta Cloud API client (Phase 1).
 * Confidential config values are read server-side and never returned to the
 * frontend. Nothing in this module ever writes secrets to logs.
 */
import crypto from "crypto";
import { getWhatsAppEnv } from "../env";

const GRAPH_URL = "https://graph.facebook.com";
const GRAPH_VERSION = "v19.0";

export interface SendTextResult {
  ok: boolean;
  messageId?: string;
  waId?: string;
  error?: string;
}

export interface SendMediaResult {
  ok: boolean;
  messageId?: string;
  waId?: string;
  error?: string;
}

export interface HubCallbackResult {
  valid: boolean;
  challenge: string | null;
}

function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Validates Meta's X-Hub-Signature-256 header against the EXACT raw request
 * body. The raw body must be preserved (never re-serialized JSON).
 */
export function verifyWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | string[] | undefined | null
): boolean {
  const { appSecret } = getWhatsAppEnv();
  if (!appSecret || !signatureHeader) return false;
  const header = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
  if (!header) return false;

  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex");

  const provided = String(header).replace(/^sha256=/, "");
  return safeEqual(provided, expected);
}

/**
 * Handles Meta's webhook GET verification handshake.
 */
export function resolveHubCallback(params: Record<string, string | string[] | undefined>): HubCallbackResult {
  const { verifyToken } = getWhatsAppEnv();
  const mode = firstParam(params["hub.mode"]);
  const challenge = firstParam(params["hub.challenge"]);
  const token = firstParam(params["hub.verify_token"]);

  if (mode === "subscribe" && token && challenge && verifyToken && token === verifyToken) {
    return { valid: true, challenge };
  }
  return { valid: false, challenge: null };
}

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

/**
 * Sends a text message to a customer via the Meta Cloud API.
 */
export async function sendTextMessage(to: string, body: string): Promise<SendTextResult> {
  const { accessToken, phoneNumberId } = getWhatsAppEnv();
  if (!accessToken || !phoneNumberId) {
    return { ok: false, error: "WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID not configured" };
  }
  if (!to || !body) {
    return { ok: false, error: "Missing recipient or message body" };
  }

  const url = `${GRAPH_URL}/${GRAPH_VERSION}/${phoneNumberId}/messages`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { preview_url: false, body },
      }),
    });

    if (!response.ok) {
      const detail = await safeErrorText(response);
      console.error(`[WHATSAPP] Meta send failed: HTTP ${response.status}`);
      if (detail) console.error(`[WHATSAPP] Meta send error detail: ${detail}`);
      return { ok: false, error: `Meta send failed (HTTP ${response.status})` };
    }

    const data = (await response.json()) as {
      messages?: { id?: string }[];
      contacts?: { wa_id?: string }[];
    };
    const messageId = data.messages?.[0]?.id;
    const waId = data.contacts?.[0]?.wa_id;

    if (!messageId) {
      return { ok: true, waId, error: undefined };
    }
    return { ok: true, messageId, waId };
  } catch (err: any) {
    console.error("[WHATSAPP] Meta send exception:", err?.message || "Unknown error");
    return { ok: false, error: "Meta send exception" };
  }
}

/**
 * Uploads a file to Meta so it gets a reusable media id for sending
 * (the same API used to handle inbound media). Server-side only.
 */
export async function uploadMedia(
  fileBuffer: Buffer,
  filename: string,
  mimeType: string
): Promise<{ id?: string; error?: string }> {
  const { accessToken, phoneNumberId } = getWhatsAppEnv();
  if (!accessToken || !phoneNumberId) {
    return { error: "WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID not configured" };
  }

  try {
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", mimeType);
    form.append("file", new Blob([new Uint8Array(fileBuffer)], { type: mimeType }), filename);

    const response = await fetch(`${GRAPH_URL}/${GRAPH_VERSION}/${phoneNumberId}/media`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });

    if (!response.ok) {
      const detail = await safeErrorText(response);
      console.error(`[WHATSAPP] Media upload failed: HTTP ${response.status}`);
      if (detail) console.error(`[WHATSAPP] Media upload error detail: ${detail}`);
      return { error: `Media upload failed (HTTP ${response.status})` };
    }

    const data = (await response.json()) as { id?: string };
    if (!data.id) return { error: "Media upload returned no id" };
    return { id: data.id };
  } catch (err: any) {
    console.error("[WHATSAPP] Media upload exception:", err?.message || "Unknown error");
    return { error: "Media upload exception" };
  }
}

/**
 * Sends a media message (image/video/audio/document/sticker) to a customer
 * via the Meta Cloud API, referencing an already-uploaded media id.
 */
export async function sendMediaMessage(params: {
  to: string;
  mediaType: "image" | "video" | "audio" | "document" | "sticker";
  mediaId: string;
  caption?: string | null;
  filename?: string | null;
}): Promise<SendMediaResult> {
  const { accessToken, phoneNumberId } = getWhatsAppEnv();
  if (!accessToken || !phoneNumberId) {
    return { ok: false, error: "WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID not configured" };
  }
  if (!params.to || !params.mediaId) {
    return { ok: false, error: "Missing recipient or media id" };
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: params.to,
    type: params.mediaType,
  };
  if (params.mediaType === "image") {
    payload.image = { id: params.mediaId, ...(params.caption ? { caption: params.caption } : {}) };
  } else if (params.mediaType === "video") {
    payload.video = { id: params.mediaId, ...(params.caption ? { caption: params.caption } : {}) };
  } else if (params.mediaType === "audio") {
    payload.audio = { id: params.mediaId };
  } else if (params.mediaType === "document") {
    payload.document = {
      id: params.mediaId,
      ...(params.caption ? { caption: params.caption } : {}),
      ...(params.filename ? { filename: params.filename } : {}),
    };
  } else if (params.mediaType === "sticker") {
    payload.sticker = { id: params.mediaId };
  }

  const url = `${GRAPH_URL}/${GRAPH_VERSION}/${phoneNumberId}/messages`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const detail = await safeErrorText(response);
      console.error(`[WHATSAPP] Meta media send failed: HTTP ${response.status}`);
      if (detail) console.error(`[WHATSAPP] Meta media send error detail: ${detail}`);
      return { ok: false, error: `Meta media send failed (HTTP ${response.status})` };
    }

    const data = (await response.json()) as {
      messages?: { id?: string }[];
      contacts?: { wa_id?: string }[];
    };
    return { ok: true, messageId: data.messages?.[0]?.id, waId: data.contacts?.[0]?.wa_id };
  } catch (err: any) {
    console.error("[WHATSAPP] Meta media send exception:", err?.message || "Unknown error");
    return { ok: false, error: "Meta media send exception" };
  }
}

async function safeErrorText(response: Response): Promise<string | null> {
  try {
    const text = await response.text();
    // Trim to avoid flooding logs with large payloads.
    return text.length > 500 ? text.slice(0, 500) : text;
  } catch {
    return null;
  }
}