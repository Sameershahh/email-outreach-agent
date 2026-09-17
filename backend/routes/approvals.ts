import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

const router = Router();

router.post("/approve", requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      campaign_id, lead_ids, email_account_id, ai_account_id,
      subject, body: emailBody, followup_enabled, scheduled_at,
    } = req.body;

    const { getCampaignById, addToQueue, logActivity } = await import("../db");
    const { scheduleFollowups } = await import("../followups");

    const campaign = await getCampaignById(campaign_id);
    if (!campaign) {
      res.status(404).json({ error: "Campaign not found" });
      return;
    }

    const queueItems = [];
    for (const leadId of lead_ids) {
      const item = await addToQueue({
        campaign_id,
        lead_id: leadId,
        email_account_id,
        ai_account_id: ai_account_id || null,
        subject: subject || "Outreach",
        body: emailBody || "",
        scheduled_at: scheduled_at || new Date().toISOString(),
        status: "approved",
        sequence_number: 1,
      });
      queueItems.push(item);

      if (followup_enabled !== false && campaign.followup_enabled) {
        await scheduleFollowups(campaign_id, leadId, email_account_id, ai_account_id || null);
      }
    }

    await logActivity({
      user_id: (req as any).userId,
      event_type: "email_scheduled",
      entity_type: "campaigns",
      entity_id: campaign_id,
      metadata: { lead_count: lead_ids.length, queue_items: queueItems.length },
    });

    res.json({ success: true, queued: queueItems.length });
  } catch (error) {
    handleDbError(error, res, "Approve email");
  }
});

export default router;
