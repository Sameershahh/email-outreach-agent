import nodemailer from "nodemailer";

const MEDIA_LABELS: Record<string, string> = {
  image: "Image",
  video: "Video",
  audio: "Audio",
  document: "Document",
  sticker: "Sticker",
  location: "Location",
  contacts: "Contact",
  reaction: "Reaction",
  button: "Button",
};

interface MediaMessageInfo {
  waId: string;
  contactName: string | null;
  messageType: string;
  body: string | null;
  timestamp: string;
  providerMessageId: string;
  conversationId: string;
}

function mediaLabel(type: string): string {
  return MEDIA_LABELS[type] || `Media (${type})`;
}

function articleFor(label: string): string {
  return /^[aeiou]/i.test(label) ? "an" : "a";
}

/**
 * Formats a raw WhatsApp wa_id into a readable phone number (e.g. 923192743646
 * -> +92 319 2743646). WhatsApp wa_ids are E.164 numbers (max 15 digits);
 * anything else (placeholder ids, hashes) is not a phone number.
 */
function formatPhoneNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  if (/^\d{1,3}\d{10}$/.test(digits)) {
    const cc = digits.slice(0, digits.length - 10);
    return `+${cc} ${digits.slice(-10, -7)} ${digits.slice(-7)}`;
  }
  return `+${digits}`;
}

/**
 * The sender's display identity: their saved profile name if we have it,
 * otherwise their phone number formatted for humans, otherwise a neutral
 * fallback. Never an opaque API/placeholder id.
 */
function senderLabel(info: MediaMessageInfo): string {
  if (info.contactName) return info.contactName;
  const phone = formatPhoneNumber(info.waId);
  return phone || "Unknown contact";
}

const smtpConfigured = Boolean(
  process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
);

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!,
      port: Number(process.env.SMTP_PORT) || 465,
      secure: (process.env.SMTP_SECURE || "true") !== "false",
      auth: {
        user: process.env.SMTP_USER!,
        pass: process.env.SMTP_PASS!,
      },
    });
  }
  return transporter;
}

/**
 * Fire-and-forget email notification when an inbound WhatsApp message is not
 * plain text (image, video, audio, document, sticker, location, contacts...).
 * The AI does not answer these, so the owner is told to review in the dashboard.
 * Sent via Gmail SMTP; never throws.
 */
export async function notifyMediaMessage(info: MediaMessageInfo): Promise<void> {
  if (!smtpConfigured) {
    console.log("[WHATSAPP] SMTP not configured - media notification email skipped");
    return;
  }

  try {
    const from = process.env.SMTP_FROM || process.env.SMTP_USER!;
    const to = process.env.WHATSAPP_MEDIA_NOTIFY_EMAIL || from;
    const senderName = senderLabel(info);
    const label = mediaLabel(info.messageType);
    const receivedAt = new Date(info.timestamp).toLocaleString();
    const phoneDisplay = formatPhoneNumber(info.waId);

    // Frontend URL comes from env (NEXT_PUBLIC_APP_URL) so the link works the
    // same in local dev and production without hardcoding anything. Supports a
    // comma-separated list - the first entry is used.
    const frontendBase = (process.env.NEXT_PUBLIC_APP_URL || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)[0];
    const chatUrl = frontendBase
      ? `${frontendBase}/whatsapp-bot?conversation=${encodeURIComponent(info.conversationId)}`
      : null;

    const body = [
      `Someone sent a WhatsApp media message and the AI did not reply to it.`,
      ``,
      `Type:        ${label}`,
      `Name:        ${senderName}`,
      phoneDisplay ? `Phone:       ${phoneDisplay}` : ``,
      `Message ID:  ${info.providerMessageId}`,
      `Received:    ${receivedAt} (UTC)`,
      info.body ? `Caption:     ${info.body}` : ``,
      chatUrl ? `Open chat:  ${chatUrl}` : ``,
      ``,
      `Review the media in the dashboard (you may be asked to log in first).`,
    ]
      .filter(Boolean)
      .join("\n");

    const infoMessage = await getTransporter().sendMail({
      from,
      to,
      subject: `[WhatsApp Bot] ${senderName} sent you ${articleFor(label)} ${label}`,
      text: body,
    });

    console.log(`[WHATSAPP] Media notification email sent to ${to} (${infoMessage.messageId})`);
  } catch (err: any) {
    console.warn("[WHATSAPP] Media notification email failed:", err?.message || err);
  }
}