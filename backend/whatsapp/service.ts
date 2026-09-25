/**
 * WhatsApp Bot service layer (Phase 1).
 * Orchestrates webhook → persistence → human-handoff → Typebot → Meta.
 */
import {
  createWhatsAppConversation,
  createWhatsAppMessage,
  deleteWhatsAppConversation as deleteConversationRow,
  getOrCreateOwner,
  getWhatsAppConversationById,
  getWhatsAppConversationByWaId,
  getWhatsAppConversations,
  getWhatsAppMessageByProviderId,
  getWhatsAppMessagesForConversation,
  getWhatsAppPrompt,
  getWhatsAppSettings,
  incrementWhatsAppUnread,
  resetWhatsAppSessions,
  updateWhatsAppConversation,
  updateWhatsAppMessageStatus,
  upsertWhatsAppPrompt,
  upsertWhatsAppSettings,
} from "../db";
import { sendMediaMessage, sendTextMessage, uploadMedia } from "./meta";
import { notifyMediaMessage } from "./notify";
import { extractPhoneNumberId, parseInboundMessages, parseMessageEchoes } from "./parser";
import { continueTypebotSession, startTypebotSession } from "./typebot";
import type {
  InboundProcessingResult,
  NormalizedWhatsAppEcho,
  NormalizedWhatsAppMessage,
  WhatsAppWebhookPayload,
} from "./types";

const DUPLICATE_ERROR_CODES = new Set(["23505", "duplicate"]);

// After a human agent replies from the mobile WhatsApp Business App, the AI
// stays quiet for this window (Coexistence mode) so the human owns the thread.
// After it elapses, the AI resumes automatically on the next customer message.
const HUMAN_TAKEOVER_WINDOW_MS = Number(process.env.WHATSAPP_HUMAN_TAKEOVER_MS) || 30 * 60 * 1000;

// A conversation's Typebot session is considered stale (and restarted from the
// top of the flow) once it has been idle longer than this. This is what makes
// Typebot edits "automatically applied": any conversation that pauses for a bit
// (or is brand new) picks up the current flow + current prompt on its next
// message, while back-and-forth conversations keep their in-flow context.
const TYPEBOT_SESSION_MAX_IDLE_MS = 30 * 60 * 1000;

function isTypebotSessionStale(lastMessageAt: string | null | undefined): boolean {
  if (!lastMessageAt) return true; // brand-new conversation, no session yet
  const last = Date.parse(lastMessageAt);
  if (Number.isNaN(last)) return true;
  return Date.now() - last > TYPEBOT_SESSION_MAX_IDLE_MS;
}

export interface DashboardStatus {
  configured: boolean;
  webhookConfigured: boolean;
  sendConfigured: boolean;
  typebotConfigured: boolean;
  phoneNumberId: string | null;
  businessAccountId: string | null;
  callbackUrl: string;
  status: string;
  conversations: number;
  messages: number;
}

export interface ConversationDetail {
  conversation: {
    id: string;
    wa_id: string;
    contact_name: string | null;
    human_handoff: boolean;
    last_human_reply_at: string | null;
    status: string;
    last_message: string | null;
    last_message_at: string | null;
    unread_count: number;
    created_at: string;
    updated_at: string;
  };
  messages: any[];
}

export async function resolveOwnerUserId(): Promise<string> {
  const owner = await getOrCreateOwner();
  return owner.id;
}

async function syncSettingsFromPayload(payload: WhatsAppWebhookPayload): Promise<void> {
  try {
    const userId = await resolveOwnerUserId();
    const phoneNumberId = extractPhoneNumberId(payload) || "";
    const businessAccountId = payload.entry?.[0]?.id || "";
    const existing = await getWhatsAppSettings(userId);
    if (phoneNumberId || businessAccountId || !existing) {
      await upsertWhatsAppSettings(userId, {
        phone_number_id: phoneNumberId || existing?.phone_number_id || null,
        business_account_id: businessAccountId || existing?.business_account_id || null,
        status: "connected",
      });
    }
  } catch (err: any) {
    console.error("[WHATSAPP] Settings sync failed:", err?.message || err);
  }
}

async function getOrCreateConversation(userId: string, waId: string, contactName: string | null) {
  const existing = await getWhatsAppConversationByWaId(userId, waId);
  if (existing) return existing;
  try {
    return await createWhatsAppConversation({
      user_id: userId,
      wa_id: waId,
      contact_name: contactName,
      human_handoff: false,
      status: "active",
    });
  } catch (err: any) {
    // Concurrent create race -> fetch the just-created row.
    const raced = await getWhatsAppConversationByWaId(userId, waId);
    if (raced) return raced;
    throw err;
  }
}

async function persistInboundMessage(
  userId: string,
  conversationId: string,
  msg: NormalizedWhatsAppMessage
) {
  return createWhatsAppMessage({
    conversation_id: conversationId,
    user_id: userId,
    provider_message_id: msg.providerMessageId,
    direction: "inbound",
    sender_type: "customer",
    message_type: msg.messageType,
    body: msg.body,
    status: "received",
    message_timestamp: msg.timestamp,
    metadata: {
      wa_id: msg.waId,
      contact_name: msg.contactName,
      phone_number_id: msg.phoneNumberId,
      ...(msg.mediaId
        ? {
            media_id: msg.mediaId,
            media_mime: msg.mediaMimeType || null,
            media_filename: msg.mediaFilename || null,
          }
        : {}),
    },
  });
}

async function touchConversation(
  conversationId: string,
  latestText: string | null,
  timestamp: string,
  incrementUnread: boolean = false
): Promise<void> {
  try {
    await updateWhatsAppConversation(conversationId, {
      last_message: latestText,
      last_message_at: timestamp,
    });
    if (incrementUnread) await incrementWhatsAppUnread(conversationId);
  } catch (err: any) {
    console.error("[WHATSAPP] Conversation touch failed:", err?.message || err);
  }
}

/**
 * Persists a business-originated echo (Coexistence mode).
 *  - Human phone replies (smb_message_echoes) are stored as outbound/human and
 *    stamp last_human_reply_at so the AI auto-pauses for a short window.
 *  - Echoes of our own API sends (message_echoes) only flip the already-stored
 *    row's status to "sent" - they are never re-inserted and never trigger AI.
 */
async function persistEchoMessage(
  userId: string,
  echo: NormalizedWhatsAppEcho
): Promise<{ persisted: boolean; duplicate: boolean }> {
  if (!echo.waId) return { persisted: false, duplicate: false };

  const conversation = await getOrCreateConversation(userId, echo.waId, null);

  const existing = await getWhatsAppMessageByProviderId(userId, echo.providerMessageId);
  if (existing) {
    if (!echo.viaPhone && existing.status !== "sent") {
      await updateWhatsAppMessageStatus(existing.id, "sent");
    }
    return { persisted: false, duplicate: true };
  }

  try {
    await createWhatsAppMessage({
      conversation_id: conversation.id,
      user_id: userId,
      provider_message_id: echo.providerMessageId,
      direction: "outbound",
      sender_type: echo.viaPhone ? "human" : "ai",
      message_type: echo.messageType,
      body: echo.body,
      status: "sent",
      message_timestamp: echo.timestamp,
      metadata: {
        via: echo.viaPhone ? "phone_app" : "meta",
        wa_id: echo.waId,
        phone_number_id: echo.phoneNumberId,
      },
    });
  } catch (err: any) {
    const code = (err as any)?.code || (err as any)?.message || "";
    const duplicate = String(code).includes("23505") || String(code).toLowerCase().includes("duplicate");
    if (duplicate) return { persisted: false, duplicate: true };
    throw err;
  }

  await updateWhatsAppConversation(conversation.id, {
    last_message: echo.body,
    last_message_at: echo.timestamp,
    ...(echo.viaPhone ? { last_human_reply_at: echo.timestamp } : {}),
  }).catch(() => null);

  return { persisted: true, duplicate: false };
}

async function sendTextReplies(userId: string, conversationId: string, waId: string, texts: string[]): Promise<number> {
  let sent = 0;
  for (const text of texts) {
    if (!text || !text.trim()) continue;
    const result = await sendTextMessage(waId, text);
    await createWhatsAppMessage({
      conversation_id: conversationId,
      user_id: userId,
      provider_message_id: result.messageId || null,
      direction: "outbound",
      sender_type: "ai",
      message_type: "text",
      body: text,
      status: result.ok ? "sent" : "failed",
      message_timestamp: new Date().toISOString(),
      metadata: { via: "meta" },
    }).catch(() => null);
    if (result.ok) sent += 1;
    await touchConversation(conversationId, text, new Date().toISOString());
  }
  return sent;
}

async function runTypebotFlow(userId: string, conversation: any, inboundBody: string): Promise<number> {
  let existingSessionId = conversation.typebot_session_id as string | null;

  // Auto-refresh: if the conversation has a session but has been idle long
  // enough that Typebot's published flow (or our prompt) likely changed, drop it
  // so the next reply runs the current flow from the top.
  if (existingSessionId && isTypebotSessionStale(conversation.last_message_at)) {
    await updateWhatsAppConversation(conversation.id, {
      typebot_session_id: null,
    }).catch(() => null);
    existingSessionId = null;
  }

  // Start a session if the conversation has no session yet.
  if (!existingSessionId) {
    const systemPrompt = await getSystemPromptFor(userId);
    const started = await startTypebotSession(systemPrompt);
    if (!started.ok || !started.sessionId) {
      console.error("[WHATSAPP] Typebot start failed:", started.error || "no session id");
      return 0;
    }
    await updateWhatsAppConversation(conversation.id, {
      typebot_session_id: started.sessionId,
    });
    if (started.texts.length > 0) {
      await sendTextReplies(userId, conversation.id, conversation.wa_id, started.texts);
    }
    const continued = await continueTypebotSession(started.sessionId, inboundBody);
    if (!continued.ok) {
      console.error("[WHATSAPP] Typebot continue failed:", continued.error || "unknown");
      return 0;
    }
    return sendTextReplies(userId, conversation.id, conversation.wa_id, continued.texts);
  }

  // Existing session -> continue the flow.
  const continued = await continueTypebotSession(existingSessionId, inboundBody);
  if (!continued.ok) {
    console.error("[WHATSAPP] Typebot continue failed:", continued.error || "unknown");
    return 0;
  }
  if (continued.sessionId && continued.sessionId !== existingSessionId) {
    await updateWhatsAppConversation(conversation.id, {
      typebot_session_id: continued.sessionId,
    });
  }
  return sendTextReplies(userId, conversation.id, conversation.wa_id, continued.texts);
}

/**
 * Processes an inbound Meta webhook payload. Never throws — every failure is
 * contained so the Express app stays healthy.
 */
export async function processWebhookEvent(payload: WhatsAppWebhookPayload): Promise<InboundProcessingResult> {
  const result: InboundProcessingResult = {
    duplicate: false,
    conversationId: null,
    messageId: null,
    repliesSent: 0,
    humanHandoff: false,
    echoesPersisted: 0,
  };

  try {
    const messages = parseInboundMessages(payload);
    const echoes = parseMessageEchoes(payload);
    if (messages.length === 0 && echoes.length === 0) {
      console.log("[WHATSAPP] Webhook received with no parseable messages (statuses/ping ignored)");
      return result;
    }

    await syncSettingsFromPayload(payload);
    const userId = await resolveOwnerUserId();

    for (const msg of messages) {
      // Idempotency: Meta webhooks can retry the same message id.
      const existing = await getWhatsAppMessageByProviderId(userId, msg.providerMessageId);
      if (existing) {
        console.log(`[WHATSAPP] Duplicate message ignored: ${msg.providerMessageId}`);
        result.duplicate = true;
        continue;
      }

      const conversation = await getOrCreateConversation(userId, msg.waId, msg.contactName);
      result.conversationId = conversation.id;

      try {
        const persisted = await persistInboundMessage(userId, conversation.id, msg);
        result.messageId = persisted.id;
      } catch (err: any) {
        // Another concurrent delivery inserted the same provider_message_id.
        if (err?.code && DUPLICATE_ERROR_CODES.has(String(err.code))) {
          console.log(`[WHATSAPP] Duplicate message ignored (race): ${msg.providerMessageId}`);
          result.duplicate = true;
          continue;
        }
        throw err;
      }
      console.log(`[WHATSAPP] Inbound message persisted: ${msg.providerMessageId}`);

      await touchConversation(conversation.id, msg.body, msg.timestamp, true);

      // Coexistence gate — a human owns this thread right now, so the AI must
      // NOT respond. Covers explicit dashboard hand-off AND any recent manual
      // reply typed on the mobile WhatsApp Business App (last_human_reply_at).
      const humanRecentlyReplied =
        conversation.last_human_reply_at &&
        Date.now() - Date.parse(conversation.last_human_reply_at) < HUMAN_TAKEOVER_WINDOW_MS;
      if (conversation.human_handoff || humanRecentlyReplied) {
        console.log(`[WHATSAPP] Coexistence: human active - no AI response for ${msg.waId}`);
        result.humanHandoff = true;
        continue;
      }

      // Only text messages are forwarded to Typebot in Phase 1. Media messages
      // are persisted for review and trigger an owner email notification, since
      // the AI does not reply to them.
      if (msg.messageType !== "text" || !msg.body) {
        console.log(`[WHATSAPP] Non-text message (${msg.messageType}) persisted, skipped Typebot`);
        void notifyMediaMessage({
          waId: msg.waId,
          contactName: msg.contactName,
          messageType: msg.messageType,
          body: msg.body,
          timestamp: msg.timestamp,
          providerMessageId: msg.providerMessageId,
          conversationId: conversation.id,
        });
        continue;
      }

      const repliesSent = await runTypebotFlow(userId, conversation, msg.body);
      result.repliesSent = repliesSent;
      console.log(`[WHATSAPP] Typebot replies sent: ${repliesSent}`);
    }

    // Coexistence: persist echoed business messages (manual phone replies stay
    // out of the AI loop; they are simply recorded so the web app stays in sync).
    for (const echo of echoes) {
      const outcome = await persistEchoMessage(userId, echo).catch((err: any) => {
        console.error("[WHATSAPP] Echo persistence failed:", err?.message || err);
        return { persisted: false, duplicate: false };
      });
      if (outcome.persisted) {
        result.echoesPersisted += 1;
        console.log(`[WHATSAPP] Echo persisted (${echo.viaPhone ? "phone" : "api"}): ${echo.providerMessageId}`);
      }
    }

    return result;
  } catch (err: any) {
    console.error("[WHATSAPP] Webhook processing error:", err?.message || err);
    return result;
  }
}

/**
 * Sends a manual message as a human via a JWT-protected dashboard endpoint.
 */
export async function sendManualMessage(userId: string, conversationId: string, body: string) {
  if (!conversationId || !body || !body.trim()) {
    return { ok: false, error: "conversation_id and message are required" };
  }

  const conversation = await getWhatsAppConversationById(userId, conversationId);
  if (!conversation) {
    return { ok: false, error: "Conversation not found" };
  }
  if (!conversation.wa_id) {
    return { ok: false, error: "Conversation has no WhatsApp id" };
  }

  const result = await sendTextMessage(conversation.wa_id, body);

  const persisted = await createWhatsAppMessage({
    conversation_id: conversation.id,
    user_id: userId,
    provider_message_id: result.messageId || null,
    direction: "outbound",
    sender_type: "human",
    message_type: "text",
    body,
    status: result.ok ? "sent" : "failed",
    message_timestamp: new Date().toISOString(),
    metadata: { via: "dashboard" },
  });

  await touchConversation(conversation.id, body, new Date().toISOString());
  // Dashboard sends are deliberate owner actions - they must NOT auto-pause the
  // AI (last_human_reply_at is only stamped for replies typed on the WhatsApp
  // phone app). Clear it so the thread isn't locked for 30 minutes.
  await updateWhatsAppConversation(conversation.id, {
    last_human_reply_at: null,
  }).catch(() => null);

  if (!result.ok) {
    return { ok: false, error: result.error || "Failed to send message", message: persisted };
  }
  return { ok: true, message: persisted };
}

/**
 * Maps an upload's MIME type to the Meta WhatsApp message type.
 */
function mediaTypeFromMime(mime: string): "image" | "video" | "audio" | "document" | "sticker" {
  const [major, sub] = mime.split("/");
  if (major === "image") return sub === "webp" ? "sticker" : "image";
  if (major === "video") return "video";
  if (major === "audio") return "audio";
  return "document";
}

/**
 * Sends a media attachment (image/video/audio/document/sticker) as a human via
 * a JWT-protected dashboard endpoint: uploads to Meta, then sends to the
 * customer, then records it as an outbound/human message in the chat.
 */
export async function sendManualMediaMessage(
  userId: string,
  conversationId: string,
  params: { buffer: Buffer; filename: string; mimeType: string; caption: string | null }
) {
  if (!conversationId || !params.buffer?.length) {
    return { ok: false, error: "conversation_id and a file are required" };
  }

  const conversation = await getWhatsAppConversationById(userId, conversationId);
  if (!conversation) {
    return { ok: false, error: "Conversation not found" };
  }
  if (!conversation.wa_id) {
    return { ok: false, error: "Conversation has no WhatsApp id" };
  }

  const mediaType = mediaTypeFromMime(params.mimeType);

  const uploaded = await uploadMedia(params.buffer, params.filename, params.mimeType);
  if (!uploaded.id) {
    return { ok: false, error: uploaded.error || "Failed to upload media" };
  }

  const result = await sendMediaMessage({
    to: conversation.wa_id,
    mediaType,
    mediaId: uploaded.id,
    caption: params.caption,
    filename: params.filename,
  });

  const persisted = await createWhatsAppMessage({
    conversation_id: conversation.id,
    user_id: userId,
    provider_message_id: result.messageId || null,
    direction: "outbound",
    sender_type: "human",
    message_type: mediaType,
    body: params.caption,
    status: result.ok ? "sent" : "failed",
    message_timestamp: new Date().toISOString(),
    metadata: {
      via: "dashboard",
      media_id: uploaded.id,
      media_mime: params.mimeType,
      media_filename: params.filename,
      caption: params.caption || null,
    },
  });

  const fallback = `[${mediaType.charAt(0).toUpperCase()}${mediaType.slice(1)}]`;
  await touchConversation(conversation.id, params.caption || fallback, new Date().toISOString());
  // Same as text sends: a dashboard media send must not auto-pause the AI.
  await updateWhatsAppConversation(conversation.id, {
    last_human_reply_at: null,
  }).catch(() => null);

  if (!result.ok) {
    return { ok: false, error: result.error || "Failed to send media", message: persisted };
  }
  return { ok: true, message: persisted };
}

/**
 * Toggles human handoff for a conversation owned by the authenticated user.
 * Turning handoff OFF also clears the recent-reply auto-pause stamp so the AI
 * resumes immediately on the next customer message (explicit operator choice
 * overrides the temporary "human is still active on the phone" window).
 */
export async function setHumanHandoff(userId: string, conversationId: string, enabled: boolean) {
  const conversation = await getWhatsAppConversationById(userId, conversationId);
  if (!conversation) {
    return { ok: false, error: "Conversation not found" };
  }
  const updated = await updateWhatsAppConversation(conversation.id, {
    human_handoff: Boolean(enabled),
    ...(enabled ? {} : { last_human_reply_at: null }),
  });
  return { ok: true, conversation: updated };
}

/**
 * Returns non-secret dashboard status for the authenticated user.
 */
export async function getWhatsAppStatus(userId: string): Promise<DashboardStatus> {
  const settings = await getWhatsAppSettings(userId).catch(() => null);
  const conversations = await getWhatsAppConversations(userId).catch(() => []);
  return {
    configured: Boolean(settings?.status === "connected"),
    webhookConfigured: Boolean(process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN),
    sendConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    typebotConfigured: Boolean(process.env.TYPEBOT_API_URL && process.env.TYPEBOT_TYPEBOT_ID),
    phoneNumberId: settings?.phone_number_id || process.env.WHATSAPP_PHONE_NUMBER_ID || null,
    businessAccountId: settings?.business_account_id || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || null,
    callbackUrl: (process.env.WHATSAPP_CALLBACK_URL || process.env.CLOUDFLARE_WEBHOOK_URL || "").replace(/\/+$/, ""),
    status: settings?.status || "disconnected",
    conversations: conversations.length,
    messages: 0,
  };
}

/**
 * Returns a conversation and its messages for the authenticated user.
 * Ownership is enforced before any data is returned.
 */
export async function getConversationDetail(userId: string, conversationId: string): Promise<ConversationDetail | null> {
  const conversation = await getWhatsAppConversationById(userId, conversationId);
  if (!conversation) return null;

  const messages = await getWhatsAppMessagesForConversation(userId, conversationId, 200);
  return {
    conversation: {
      id: conversation.id,
      wa_id: conversation.wa_id,
      contact_name: conversation.contact_name,
      human_handoff: conversation.human_handoff,
      last_human_reply_at: conversation.last_human_reply_at || null,
      status: conversation.status,
      last_message: conversation.last_message,
      last_message_at: conversation.last_message_at,
      unread_count: conversation.unread_count,
      created_at: conversation.created_at,
      updated_at: conversation.updated_at,
    },
    messages,
  };
}

/**
 * Returns the current system prompt for the owner user.
 * Public read: the Typebot flow's prompt webhook node fetches this (via the
 * Worker) and uses it to generate every response, so saved updates are picked
 * up automatically on the next user message.
 */
export async function getOwnerSystemPrompt(): Promise<string> {
  const userId = await resolveOwnerUserId();
  return getSystemPromptFor(userId);
}

export async function getSystemPromptFor(userId: string): Promise<string> {
  const row = await getWhatsAppPrompt(userId).catch(() => null);
  return row?.prompt || "";
}

/**
 * Updates the single persisted prompt row. Default mode is APPEND: the new
 * text is joined onto the existing prompt ("\n\n" separator) and the SAME row
 * is updated in place - no history/no new entries. Passing mode "replace"
 * overwrites the whole prompt.
 */
export async function updateSystemPrompt(
  userId: string,
  addition: string,
  mode: "append" | "replace" = "append"
): Promise<{ ok: boolean; prompt: string; error?: string }> {
  const text = (addition || "").trim();
  if (!text) {
    return { ok: false, prompt: "", error: "Prompt text is required" };
  }

  const existing = await getSystemPromptFor(userId);

  let merged: string;
  if (mode === "replace") {
    merged = text;
  } else if (!existing || !existing.trim()) {
    merged = text;
  } else if (existing.replace(/\s+$/, "").endsWith(text)) {
    // Idempotent: the exact text is already appended - keep the prompt as is.
    merged = existing;
  } else {
    merged = `${existing.replace(/\s+$/, "")}\n\n${text}`;
  }

  const saved = await upsertWhatsAppPrompt(userId, merged);

  // Force every conversation to start a fresh Typebot session so the updated
  // prompt is picked up on the next inbound message.
  await resetWhatsAppSessions(userId);

  return { ok: true, prompt: saved.prompt };
}

/**
 * Deletes a conversation (and its messages via ON DELETE CASCADE) owned by the
 * authenticated user. Nothing else is touched (no Typebot/Meta cleanup).
 */
export async function deleteConversation(userId: string, conversationId: string) {
  const ok = await deleteConversationRow(userId, conversationId);
  if (!ok) return { ok: false, error: "Conversation not found" };
  return { ok: true };
}

/**
 * Forces every conversation owned by the user to start a fresh Typebot session
 * on its next inbound message, so the just-edited Typebot flow is applied.
 */
export async function resetAllSessions(userId: string) {
  const ok = await resetWhatsAppSessions(userId);
  return { ok, error: ok ? undefined : "Failed to reset sessions" };
}