/**
 * WhatsApp Bot (Phase 1) - internal module types.
 * These describe the Meta Cloud API webhook payload and normalized messages.
 */
import type { WhatsAppDirection, WhatsAppSenderType } from "../../shared/types/database";

export interface WhatsAppWebhookPayload {
  object: string;
  entry: WhatsAppWebhookEntry[];
}

interface WhatsAppWebhookEntry {
  id?: string;
  changes: WhatsAppWebhookChange[];
}

interface WhatsAppWebhookChange {
  value: WhatsAppWebhookValue;
  field?: string;
}

interface WhatsAppWebhookValue {
  messaging_product?: string;
  metadata?: {
    display_phone_number?: string;
    phone_number_id?: string;
  };
  contacts?: WhatsAppContact[];
  messages?: WhatsAppInboundMessage[];
  message_echoes?: WhatsAppEchoMessage[];
  statuses?: unknown[];
}

export interface WhatsAppContact {
  profile?: { name?: string };
  wa_id?: string;
}

export interface WhatsAppInboundMessage {
  from?: string;
  id?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  image?: { mime_type?: string; sha256?: string; id?: string; caption?: string };
  video?: { mime_type?: string; id?: string; caption?: string };
  audio?: { mime_type?: string; id?: string };
  document?: { mime_type?: string; id?: string; filename?: string; caption?: string };
  sticker?: { mime_type?: string; id?: string };
  location?: { id?: string; name?: string; address?: string; latitude?: number; longitude?: number };
  context?: unknown;
}

/**
 * A business-originated echoed message. Meta delivers echoes of messages sent
 * from the business number under two webhook fields:
 *  - "smb_message_echoes": a manual reply typed on the mobile WhatsApp Business
 *    App by a human agent (Coexistence mode).
 *  - "message_echoes": an echo of a message the business sent via the Graph API
 *    (our AI/dashboard sends), confirming delivery.
 */
export interface WhatsAppEchoMessage {
  id?: string;
  recipient_wa_id?: string;
  from?: string;
  type?: string;
  text?: { body?: string };
  timestamp?: string;
}

export interface NormalizedWhatsAppMessage {
  waId: string;
  contactName: string | null;
  providerMessageId: string;
  messageType: string;
  body: string | null;
  timestamp: string;
  phoneNumberId: string | null;
  /** Meta media id - set for image/video/audio/document/sticker messages. */
  mediaId: string | null;
  mediaMimeType: string | null;
  mediaFilename: string | null;
}

export interface NormalizedWhatsAppEcho {
  waId: string;
  providerMessageId: string;
  messageType: string;
  body: string | null;
  timestamp: string;
  phoneNumberId: string | null;
  /** true = human typed it on the phone (smb_message_echoes); false = our API send. */
  viaPhone: boolean;
}

export interface TypebotMessage {
  text?: string;
  type?: string;
  url?: string;
  content?: string | Record<string, unknown>;
  [key: string]: unknown;
}

export interface InboundProcessingResult {
  duplicate: boolean;
  conversationId: string | null;
  messageId: string | null;
  repliesSent: number;
  humanHandoff: boolean;
  echoesPersisted: number;
}

export const MESSAGE_DIRECTION: Record<string, WhatsAppDirection> = {
  inbound: "inbound",
  outbound: "outbound",
};

export const MESSAGE_SENDER: Record<string, WhatsAppSenderType> = {
  customer: "customer",
  ai: "ai",
  human: "human",
  system: "system",
};