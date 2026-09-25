import { Router, Request, Response } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth";
import { checkRateLimit } from "../security/rate-limit";
import { resolveHubCallback, verifyWebhookSignature } from "../whatsapp/meta";
import {
  deleteConversation,
  getConversationDetail,
  getOwnerSystemPrompt,
  getWhatsAppStatus,
  processWebhookEvent,
  resetAllSessions,
  sendManualMediaMessage,
  sendManualMessage,
  setHumanHandoff,
  updateSystemPrompt,
} from "../whatsapp/service";
import type { WhatsAppWebhookPayload } from "../whatsapp/types";
import { getWhatsAppConversations } from "../db";
import { handleDbError } from "./_helpers";

const router = Router();

function userIdOf(req: Request): string {
  return (req as any).userId as string;
}

/**
 * Meta webhook GET verification handshake (hub.challenge).
 * Public endpoint - Meta cannot send a JWT.
 */
router.get("/webhook", async (req: Request, res: Response) => {
  const { valid, challenge } = resolveHubCallback(req.query as Record<string, string | string[] | undefined>);
  if (!valid) {
    console.warn("[WHATSAPP] Webhook verification failed - verify_token mismatch");
    return res.status(403).send("Verification failed");
  }
  return res.status(200).send(challenge);
});

/**
 * Meta webhook POST - inbound WhatsApp messages.
 * Public endpoint. Body is raw (express.raw) and verified via X-Hub-Signature-256.
 */
router.post("/webhook", async (req: Request, res: Response) => {
  const signature = req.headers["x-hub-signature-256"];
  const rawBody = req.body;

  if (!verifyWebhookSignature(rawBody, signature)) {
    console.warn("[WHATSAPP] Webhook signature verification failed");
    return res.status(403).json({ error: "Invalid signature" });
  }

  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(rawBody.toString("utf8")) as WhatsAppWebhookPayload;
  } catch {
    return res.status(400).json({ error: "Invalid JSON body" });
  }

  if (payload.object !== "whatsapp_business_account") {
    return res.status(200).json({ success: true, note: "Ignored non-whatsapp event" });
  }

  const result = await processWebhookEvent(payload);
  return res.status(200).json({ success: true, ...result });
});

/**
 * Dashboard: non-secret WhatsApp status / config.
 */
router.get("/settings", requireAuth, async (req: Request, res: Response) => {
  try {
    const status = await getWhatsAppStatus(userIdOf(req));
    res.json({ success: true, ...status });
  } catch (error: any) {
    handleDbError(error, res, "Get WhatsApp settings");
  }
});

/**
 * Dashboard: conversation list.
 */
router.get("/conversations", requireAuth, async (req: Request, res: Response) => {
  try {
    const conversations = await getWhatsAppConversations(userIdOf(req));
    res.json({ success: true, conversations: conversations || [] });
  } catch (error: any) {
    handleDbError(error, res, "Get WhatsApp conversations");
  }
});

/**
 * Dashboard: messages for one conversation (ownership-checked).
 */
router.get("/conversations/:id/messages", requireAuth, async (req: Request, res: Response) => {
  try {
    const detail = await getConversationDetail(userIdOf(req), String(req.params.id));
    if (!detail) {
      return res.status(404).json({ error: "Conversation not found" });
    }
    res.json({ success: true, ...detail });
  } catch (error: any) {
    handleDbError(error, res, "Get WhatsApp conversation messages");
  }
});

/**
 * Dashboard: toggle human handoff for a conversation.
 */
router.patch("/conversations/:id/handoff", requireAuth, async (req: Request, res: Response) => {
  try {
    const enabled = Boolean(req.body?.human_handoff);
    const result = await setHumanHandoff(userIdOf(req), String(req.params.id), enabled);
    if (!result.ok) {
      return res.status(result.error?.includes("not found") ? 404 : 400).json({ error: result.error });
    }
    res.json({ success: true, conversation: result.conversation });
  } catch (error: any) {
    handleDbError(error, res, "Toggle WhatsApp human handoff");
  }
});

/**
 * Dashboard: send a message as a human.
 */
router.post("/send", requireAuth, async (req: Request, res: Response) => {
  try {
    const rate = checkRateLimit(`whatsapp-send-${userIdOf(req)}`, 30, 60);
    if (!rate.allowed) {
      return res.status(429).json({
        error: "Too many messages. Please wait a moment.",
        resetSeconds: rate.resetSeconds,
      });
    }

    const { conversation_id, body } = req.body || {};
    const result = await sendManualMessage(userIdOf(req), conversation_id, body);
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    handleDbError(error, res, "Send WhatsApp message");
  }
});

/**
 * Dashboard: send a media attachment (image/video/audio/document/sticker) as a
 * human. The file is uploaded to Meta server-side and sent to the customer.
 */
const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 16 * 1024 * 1024 },
});

router.post("/send-media", requireAuth, mediaUpload.single("file"), async (req: Request, res: Response) => {
  try {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) {
      return res.status(400).json({ error: "A file is required" });
    }

    const rate = checkRateLimit(`whatsapp-send-${userIdOf(req)}`, 30, 60);
    if (!rate.allowed) {
      return res.status(429).json({
        error: "Too many messages. Please wait a moment.",
        resetSeconds: rate.resetSeconds,
      });
    }

    const { conversation_id } = req.body || {};
    const caption = String(req.body?.caption || "").trim() || null;

    const result = await sendManualMediaMessage(userIdOf(req), conversation_id, {
      buffer: file.buffer,
      filename: file.originalname,
      mimeType: file.mimetype || "application/octet-stream",
      caption,
    });
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.json({ success: true, message: result.message });
  } catch (error: any) {
    handleDbError(error, res, "Send WhatsApp media");
  }
});

/**
 * Public: current bot prompt, shaped for the Typebot flow's webhook node
 * (bodyPath "data.system_prompt"). The Worker serves this on GET (non-Meta
 * handshake) so the flow always receives the latest saved prompt.
 */
router.get("/prompt", async (_req: Request, res: Response) => {
  try {
    const system_prompt = await getOwnerSystemPrompt();
    res.json({ success: true, data: { system_prompt } });
  } catch (error: any) {
    handleDbError(error, res, "Get WhatsApp prompt");
  }
});

/**
 * Dashboard: append (or replace) the bot's system prompt. Updates the single
 * persisted row in place - appending never creates a new entry.
 */
router.post("/prompt", requireAuth, async (req: Request, res: Response) => {
  try {
    const { prompt, mode } = req.body || {};
    const result = await updateSystemPrompt(
      userIdOf(req),
      typeof prompt === "string" ? prompt : "",
      mode === "replace" ? "replace" : "append"
    );
    if (!result.ok) {
      return res.status(400).json({ error: result.error });
    }
    res.json({ success: true, data: { system_prompt: result.prompt } });
  } catch (error: any) {
    handleDbError(error, res, "Update WhatsApp prompt");
  }
});

/**
 * Dashboard: reset all Typebot sessions for the user, so every conversation
 * picks up the latest published Typebot flow on its next message.
 */
router.post("/sessions/reset", requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await resetAllSessions(userIdOf(req));
    if (!result.ok) {
      return res.status(500).json({ error: result.error });
    }
    res.json({ success: true });
  } catch (error: any) {
    handleDbError(error, res, "Reset WhatsApp sessions");
  }
});

/**
 * Dashboard: delete a conversation and its messages from the database.
 * Ownership-checked; nothing else (Typebot/Meta) is touched.
 */
router.delete("/conversations/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const result = await deleteConversation(userIdOf(req), String(req.params.id));
    if (!result.ok) {
      return res.status(404).json({ error: result.error });
    }
    res.json({ success: true });
  } catch (error: any) {
    handleDbError(error, res, "Delete WhatsApp conversation");
  }
});

/**
 * Dashboard: fetch a WhatsApp media binary (image/video/audio/document/sticker)
 * from Meta by media id. Proxied server-side so the Graph access token is never
 * exposed to the browser. Authenticated (dashboard only).
 */
router.get("/media/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const mediaId = String(req.params.id);
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    if (!token) {
      return res.status(503).json({ error: "WhatsApp not configured" });
    }

    const metaRes = await fetch(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(mediaId)}?fields=url,mime_type`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!metaRes.ok) {
      const detail = await metaRes.text();
      console.warn(`[WHATSAPP] Media metadata fetch failed (${metaRes.status}): ${detail.slice(0, 200)}`);
      return res.status(metaRes.status).json({ error: "Media not found" });
    }
    const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
    if (!meta.url) {
      return res.status(404).json({ error: "Media URL unavailable" });
    }

    const mediaRes = await fetch(meta.url, { headers: { Authorization: `Bearer ${token}` } });
    if (!mediaRes.ok) {
      return res.status(mediaRes.status).json({ error: "Media download failed" });
    }

    const contentType = meta.mime_type || mediaRes.headers.get("content-type") || "application/octet-stream";
    const buffer = Buffer.from(await mediaRes.arrayBuffer());

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "private, max-age=300");
    res.setHeader("Content-Length", String(buffer.byteLength));
    const filename = String(req.query.filename || "").trim();
    if (filename) {
      res.setHeader("Content-Disposition", `inline; filename="${filename.replace(/["\\]/g, "_")}"`);
    }
    res.send(buffer);
  } catch (error: any) {
    console.warn("[WHATSAPP] Media fetch error:", error?.message || error);
    res.status(500).json({ error: "Failed to fetch media" });
  }
});

export default router;