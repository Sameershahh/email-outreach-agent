/**
 * WhatsApp webhook payload parser.
 * Converts a Meta Cloud API webhook payload into normalized inbound messages.
 */
import type {
  NormalizedWhatsAppEcho,
  NormalizedWhatsAppMessage,
  WhatsAppWebhookPayload,
} from "./types";

// Whitelist must stay in sync with the migration 015 whatsapp_messages CHECK
// constraint. Anything else is clamped to "unknown" so inserts never fail.
const ALLOWED_MESSAGE_TYPES = new Set([
  "text",
  "image",
  "video",
  "audio",
  "document",
  "location",
  "contacts",
  "sticker",
  "reaction",
  "button",
  "unknown",
]);

function normalizeMessageType(type: string | undefined): string {
  if (!type) return "unknown";
  return ALLOWED_MESSAGE_TYPES.has(type) ? type : "unknown";
}

export function extractPhoneNumberId(payload: WhatsAppWebhookPayload): string | null {
  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const metadata = change.value?.metadata;
      if (metadata?.phone_number_id) return metadata.phone_number_id;
    }
  }
  return null;
}

export function parseInboundMessages(payload: WhatsAppWebhookPayload): NormalizedWhatsAppMessage[] {
  const messages: NormalizedWhatsAppMessage[] = [];

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      if (change.field && change.field !== "messages") continue;
      const value = change.value;
      if (!value) continue;

      const waId = value.contacts?.[0]?.wa_id || "";
      const contactName = value.contacts?.[0]?.profile?.name || null;
      const phoneNumberId = value.metadata?.phone_number_id || null;
      const businessNumber = value.metadata?.display_phone_number || "";

      for (const msg of value.messages || []) {
        if (!msg.id) continue;

        // Coexistence guard: reflected messages that the business number sent
        // (e.g. delivered under a "messages" change) are NOT customer messages.
        if (
          msg.from &&
          businessNumber &&
          normalizePhone(msg.from) === normalizePhone(businessNumber)
        ) {
          continue;
        }

        const body = extractBody(msg);
        const timestamp = msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : new Date().toISOString();
        const media = extractMedia(msg);

        messages.push({
          waId: msg.from || waId,
          contactName,
          providerMessageId: msg.id,
          messageType: normalizeMessageType(msg.type),
          body,
          timestamp,
          phoneNumberId,
          mediaId: media.id,
          mediaMimeType: media.mime,
          mediaFilename: media.filename,
        });
      }
    }
  }

  return messages;
}

function normalizePhone(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Parses business-originated echoed messages (Coexistence mode).
 *  - field "smb_message_echoes" -> human manual replies typed on the phone.
 *  - field "message_echoes" -> echoes of messages the business sent via API.
 * These are never treated as customer messages and never trigger Typebot.
 */
export function parseMessageEchoes(payload: WhatsAppWebhookPayload): NormalizedWhatsAppEcho[] {
  const echoes: NormalizedWhatsAppEcho[] = [];

  for (const entry of payload.entry || []) {
    for (const change of entry.changes || []) {
      const field = change.field || "";
      if (field !== "smb_message_echoes" && field !== "message_echoes") continue;
      const value = change.value;
      if (!value) continue;

      const phoneNumberId = value.metadata?.phone_number_id || null;
      const contactWaId = value.contacts?.[0]?.wa_id || "";

      for (const msg of value.message_echoes || []) {
        if (!msg.id) continue;

        const body = extractBody(msg);
        const timestamp = msg.timestamp
          ? new Date(Number(msg.timestamp) * 1000).toISOString()
          : new Date().toISOString();

        echoes.push({
          waId: msg.recipient_wa_id || contactWaId,
          providerMessageId: msg.id,
          messageType: normalizeMessageType(msg.type),
          body,
          timestamp,
          phoneNumberId,
          viaPhone: field === "smb_message_echoes",
        });
      }
    }
  }

  return echoes;
}

function extractBody(msg: {
  type?: string;
  text?: { body?: string };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string };
  location?: { name?: string; address?: string; latitude?: number; longitude?: number };
  button?: { text?: string };
}): string | null {
  if (msg.type === "text") return msg.text?.body || null;
  if (msg.type === "button") return msg.button?.text || null;
  if (msg.type === "image") return msg.image?.caption || null;
  if (msg.type === "video") return msg.video?.caption || null;
  if (msg.type === "document") return msg.document?.caption || null;
  if (msg.type === "location") {
    const l = msg.location;
    if (!l) return null;
    const label = [l.name, l.address].filter(Boolean).join(", ");
    return label || (typeof l.latitude === "number" ? `${l.latitude},${l.longitude}` : null);
  }
  return null;
}

function extractMedia(msg: {
  image?: { id?: string; mime_type?: string };
  video?: { id?: string; mime_type?: string };
  audio?: { id?: string; mime_type?: string };
  document?: { id?: string; mime_type?: string; filename?: string };
  sticker?: { id?: string; mime_type?: string };
}): { id: string | null; mime: string | null; filename: string | null } {
  const media = msg.image || msg.video || msg.audio || msg.document || msg.sticker;
  if (!media) return { id: null, mime: null, filename: null };
  return {
    id: media.id || null,
    mime: media.mime_type || null,
    filename: msg.document?.filename || null,
  };
}