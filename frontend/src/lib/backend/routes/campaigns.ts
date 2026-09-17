import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

const router = Router();

function extractSenderName(
  assetName?: string | null,
  assetDescription?: string | null,
  emailAccountEmail?: string | null,
): string | null {
  if (assetName) {
    const dashMatch = assetName.match(/^(.+?)\s*-\s*(Resume|CV|Cover\s*Letter)/i);
    if (dashMatch) return dashMatch[1].trim();
    const cleaned = assetName.replace(/\.(pdf|docx?|txt)$/i, "").trim();
    if (cleaned.length > 2 && cleaned.length < 60) return cleaned;
  }
  if (assetDescription) {
    const nameMatch = assetDescription.match(
      /(?:name|sender|from|signed|candidate)[:\s]+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/i,
    );
    if (nameMatch) return nameMatch[1].trim();
  }
  if (emailAccountEmail) {
    return emailAccountEmail.split("@")[0];
  }
  return null;
}

router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getCampaigns } = await import("../db");
    const userId = (req as any).userId;
    const emailAccountId = req.query.email_account_id as string | undefined;
    if (!emailAccountId) {
      res.json({ success: true, campaigns: [] });
      return;
    }
    const campaigns = await getCampaigns(userId, emailAccountId);
    res.json({ success: true, campaigns });
  } catch (error) {
    handleDbError(error, res, "Get campaigns");
  }
});

router.get("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getCampaignById } = await import("../db");
    const campaign = await getCampaignById(req.params.id as string);
    if (!campaign) {
      res.status(404).json({ error: "Campaign not found" });
      return;
    }
    res.json({ success: true, campaign });
  } catch (error) {
    handleDbError(error, res, "Get campaign");
  }
});

router.post("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { createCampaign } = await import("../db");
    const { attached_asset_ids, target_roles, target_job_types, target_keywords } = req.body;

    if (!req.body.email_account_id) {
      res.status(400).json({ error: "email_account_id is strictly required" });
      return;
    }

    const campaignData = {
      ...req.body,
      email_account_id: req.body.email_account_id,
      attached_asset_ids: attached_asset_ids ? (typeof attached_asset_ids === "string" ? JSON.parse(attached_asset_ids as string) : attached_asset_ids) : [],
      target_roles: target_roles ? (typeof target_roles === "string" ? JSON.parse(target_roles as string) : target_roles) : [],
      target_job_types: target_job_types ? (typeof target_job_types === "string" ? JSON.parse(target_job_types as string) : target_job_types) : [],
      target_keywords: target_keywords ? (typeof target_keywords === "string" ? JSON.parse(target_keywords as string) : target_keywords) : [],
      custom_prompt: req.body.custom_prompt || null,
      followup_delay_days: req.body.followup_delay_days || 3,
      max_followups: req.body.max_followups || 2,
    };
    console.log(`[CREATE CAMPAIGN] Binding campaign to account: ${campaignData.email_account_id}`);
    let campaign;
    try {
      campaign = await createCampaign((req as any).userId, campaignData);
    } catch (insertErr: any) {
      const isColErr = insertErr?.code === "42703" || insertErr?.message?.includes("column") || insertErr?.code === "PGRST204";
      if (isColErr) {
        console.error("Campaigns table missing required columns. Cannot save attachments.", insertErr?.message);
        res.status(500).json({ error: "Campaign created but attachments could not be saved. Please run the database migration first." });
        return;
      } else {
        throw insertErr;
      }
    }
    res.status(201).json({ success: true, campaign });
  } catch (error) {
    handleDbError(error, res, "Create campaign");
  }
});

router.patch("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { updateCampaign } = await import("../db");
    const { id, email_account_id: _immutable, ...updates } = req.body;
    const campaignId = req.params.id as string;

    // email_account_id is immutable after creation
    if (_immutable) {
      res.status(400).json({ error: "Cannot change email_account_id after creation. Delete and recreate the campaign." });
      return;
    }

    if (updates.attached_asset_ids && typeof updates.attached_asset_ids === "string") {
      updates.attached_asset_ids = JSON.parse(updates.attached_asset_ids);
    }
    if (updates.target_roles && typeof updates.target_roles === "string") {
      updates.target_roles = JSON.parse(updates.target_roles);
    }
    if (updates.target_job_types && typeof updates.target_job_types === "string") {
      updates.target_job_types = JSON.parse(updates.target_job_types);
    }
    if (updates.target_keywords && typeof updates.target_keywords === "string") {
      updates.target_keywords = JSON.parse(updates.target_keywords);
    }

    let campaign;
    try {
      campaign = await updateCampaign(campaignId, updates);
    } catch (updateErr: any) {
      const isColErr = updateErr?.code === "42703" || updateErr?.message?.includes("column") || updateErr?.code === "PGRST204";
      if (isColErr) {
        console.error("Campaigns table missing required columns. Cannot save attachments.", updateErr?.message);
        res.status(500).json({ error: "Campaign updated but attachments could not be saved. Please run the database migration first." });
        return;
      } else {
        throw updateErr;
      }
    }
    res.json({ success: true, campaign });
  } catch (error) {
    handleDbError(error, res, "Update campaign");
  }
});

router.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { deleteCampaign } = await import("../db");
    await deleteCampaign(req.params.id as string);
    res.json({ success: true });
  } catch (error) {
    handleDbError(error, res, "Delete campaign");
  }
});

router.post("/:id/activate", requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      getCampaignById, updateCampaign, addToQueue,
      addLeadsToCampaign, hasDuplicateQueueEntry, logActivity, getEmailAccounts,
    } = await import("../db");
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const campaignId = req.params.id as string;

    const campaign = await getCampaignById(campaignId);
    if (!campaign) {
      res.status(404).json({ error: "Campaign not found" });
      return;
    }

    if (campaign.status === "active") {
      res.status(400).json({ error: "Campaign is already active" });
      return;
    }

    if (!campaign.email_account_id) {
      res.status(400).json({ error: "Campaign has no email_account_id. Edit the campaign and assign an email account." });
      return;
    }

    const emailAccounts = await getEmailAccounts(userId);
    const campaignAccount = emailAccounts.find((a) => a.id === campaign.email_account_id);
    if (!campaignAccount || campaignAccount.status !== "connected") {
      res.status(400).json({ error: "Campaign email account not found or not connected." });
      return;
    }

    const sb = getSupabaseAdmin();
    // Leads are GLOBAL — all leads visible to all connected Gmail accounts
    const { fetchAllLeads } = await import("../db");
    const baseQuery = sb
      .from("leads")
      .select("id, email, name, first_name, last_name, company, role, job_title, position, source, domain, email_account_id, status, engagement_type")
      .eq("user_id", userId)
      .eq("status", "new")
      .neq("email", "__deleted_leads__@system.local")
      .order("created_at", { ascending: true });
    const scopedLeadsData = await fetchAllLeads(baseQuery);
    let scopedLeads = scopedLeadsData || [];

    // Filter by engagement_type if campaign specifies one
    if (campaign.engagement_type) {
      scopedLeads = scopedLeads.filter((lead: any) => (lead.engagement_type || "job") === campaign.engagement_type);
      console.log(`[ACTIVATE] After engagement_type filter (${campaign.engagement_type}): ${scopedLeads.length} leads`);
    }

    const hasTargeting = (campaign.target_roles?.length > 0) || (campaign.target_job_types?.length > 0);

    let roles: string[] = [];
    if (campaign.target_roles) {
      if (typeof campaign.target_roles === "string") {
        try { roles = JSON.parse(campaign.target_roles as string); } catch { roles = [campaign.target_roles as string]; }
      } else if (Array.isArray(campaign.target_roles)) {
        roles = campaign.target_roles.flat();
      }
    }
    roles = roles.filter((r): r is string => typeof r === "string" && r.trim().length > 0);
    roles = roles.flatMap((r) => r.split(",").map((s) => s.trim()).filter(Boolean));

    let jobTypes: string[] = [];
    if (campaign.target_job_types) {
      if (typeof campaign.target_job_types === "string") {
        try { jobTypes = JSON.parse(campaign.target_job_types as string); } catch { jobTypes = [campaign.target_job_types as string]; }
      } else if (Array.isArray(campaign.target_job_types)) {
        jobTypes = campaign.target_job_types.flat();
      }
    }
    jobTypes = jobTypes.filter((jt): jt is string => typeof jt === "string" && jt.trim().length > 0);
    jobTypes = jobTypes.flatMap((jt) => jt.split(",").map((s) => s.trim()).filter(Boolean));

    let matchedLeadIds: string[];
    if (hasTargeting) {
      const normalize = (s: string) => s.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();

      const matchByRole = (lead: any): boolean => {
        if (roles.length === 0) return true;
        const leadRole = normalize(lead.role || "");
        const leadJobTitle = normalize(lead.job_title || "");
        const leadPosition = normalize(lead.position || "");
        return roles.some((r) => {
          const target = normalize(r);
          return leadRole.includes(target) || leadJobTitle.includes(target) || leadPosition.includes(target);
        });
      };

      const matchByJobType = (lead: any): boolean => {
        if (jobTypes.length === 0) return true;
        const leadRole = normalize(lead.role || "");
        const leadSource = normalize(lead.source || "");
        return jobTypes.some((jt) => {
          const target = normalize(jt);
          return leadRole.includes(target) || leadSource.includes(target);
        });
      };

      // Pass 1: match both role AND job type
      matchedLeadIds = scopedLeads.filter((lead) => matchByRole(lead) && matchByJobType(lead)).map((l) => l.id);

      // Pass 2: if zero matches, fall back to role-only (job types are soft preference)
      if (matchedLeadIds.length === 0 && roles.length > 0) {
        console.log(`[ACTIVATE] No leads matched role+jobType, falling back to role-only matching`);
        matchedLeadIds = scopedLeads.filter((lead) => matchByRole(lead)).map((l) => l.id);
      }
    } else {
      matchedLeadIds = scopedLeads.map((l) => l.id);
    }

    if (matchedLeadIds.length === 0) {
      const criteriaParts: string[] = [];
      if (roles.length > 0) criteriaParts.push(`roles [${roles.join(", ")}]`);
      if (jobTypes.length > 0) criteriaParts.push(`job types [${jobTypes.join(", ")}]`);
      const criteria = criteriaParts.length > 0 ? ` (${criteriaParts.join(", ")})` : "";
      res.status(400).json({
        error: `0 leads matched target criteria${criteria} for this email account.`,
      });
      return;
    }

    try {
      await addLeadsToCampaign(campaignId, matchedLeadIds);
    } catch { /* ignore duplicates */ }

    let queued = 0;
    const now = new Date();

    for (let i = 0; i < matchedLeadIds.length; i++) {
      const leadId = matchedLeadIds[i];
      const exists = await hasDuplicateQueueEntry(campaignId, leadId, 1);
      if (exists) continue;

      const scheduledAt = new Date(now.getTime() + i * 60000);
      await addToQueue({
        campaign_id: campaignId,
        lead_id: leadId,
        email_account_id: campaign.email_account_id,
        ai_account_id: null,
        template_id: campaign.default_template_id,
        asset_id: campaign.default_asset_id,
        sequence_number: 1,
        subject: "",
        body: "",
        scheduled_at: scheduledAt.toISOString(),
        status: "scheduled",
        attempt_count: 0,
      });
      queued++;
    }

    await updateCampaign(campaignId, { status: "active" });

    await logActivity({
      user_id: userId,
      event_type: "campaign_activated",
      entity_type: "campaigns",
      entity_id: campaignId,
      metadata: { queued, total_leads: matchedLeadIds.length, targeting: hasTargeting },
    });

    res.json({ success: true, queued, total_leads: matchedLeadIds.length });
  } catch (error) {
    handleDbError(error, res, "Activate campaign");
  }
});

// =============================================================================
// POST /:id/start — Activate campaign and queue leads (strict filtering)
// =============================================================================
router.post("/:id/start", requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      getCampaignById, updateCampaign, addToQueue,
      addLeadsToCampaign, hasDuplicateQueueEntry, logActivity, getEmailAccounts,
    } = await import("../db");
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const campaignId = req.params.id as string;
    console.log(`[START] Request for campaign ${campaignId} by user ${userId}`);

    const campaign = await getCampaignById(campaignId);
    if (!campaign) {
      res.status(404).json({ error: "Campaign not found" });
      return;
    }

    if (campaign.status === "active") {
      res.status(400).json({ error: "Campaign is already active" });
      return;
    }

    if (!campaign.email_account_id) {
      res.status(400).json({ error: "Campaign has no email_account_id. Edit the campaign and assign an email account." });
      return;
    }

    const emailAccounts = await getEmailAccounts(userId);
    const campaignAccount = emailAccounts.find((a) => a.id === campaign.email_account_id);
    if (!campaignAccount || campaignAccount.status !== "connected") {
      res.status(400).json({ error: "Campaign email account not found or not connected. Please reconnect your Gmail account." });
      return;
    }

    const sb = getSupabaseAdmin();
    // Leads are GLOBAL — all leads visible to all connected Gmail accounts
    const { fetchAllLeads } = await import("../db");
    const baseQuery = sb
      .from("leads")
      .select("id, email, name, first_name, last_name, company, role, job_title, position, source, domain, email_account_id, status, engagement_type")
      .eq("user_id", userId)
      .eq("status", "new")
      .neq("email", "__deleted_leads__@system.local")
      .order("created_at", { ascending: true });
    const scopedLeadsData = await fetchAllLeads(baseQuery);
    let scopedLeads = scopedLeadsData || [];
    console.log(`[START] Fetched ${scopedLeads.length} leads (global)`);

    // Filter by engagement_type if campaign specifies one
    if (campaign.engagement_type) {
      scopedLeads = scopedLeads.filter((lead: any) => (lead.engagement_type || "job") === campaign.engagement_type);
      console.log(`[START] After engagement_type filter (${campaign.engagement_type}): ${scopedLeads.length} leads`);
    }

    let roles: string[] = [];
    if (campaign.target_roles) {
      if (typeof campaign.target_roles === "string") {
        try { roles = JSON.parse(campaign.target_roles as string); } catch { roles = [campaign.target_roles as string]; }
      } else if (Array.isArray(campaign.target_roles)) {
        roles = campaign.target_roles.flat();
      }
    }
    roles = roles.filter((r): r is string => typeof r === "string" && r.trim().length > 0);
    // Flatten comma-separated role strings
    roles = roles.flatMap((r) => r.split(",").map((s) => s.trim()).filter(Boolean));

    let jobTypes: string[] = [];
    if (campaign.target_job_types) {
      if (typeof campaign.target_job_types === "string") {
        try { jobTypes = JSON.parse(campaign.target_job_types as string); } catch { jobTypes = [campaign.target_job_types as string]; }
      } else if (Array.isArray(campaign.target_job_types)) {
        jobTypes = campaign.target_job_types.flat();
      }
    }
    jobTypes = jobTypes.filter((jt): jt is string => typeof jt === "string" && jt.trim().length > 0);
    jobTypes = jobTypes.flatMap((jt) => jt.split(",").map((s) => s.trim()).filter(Boolean));

    const hasTargeting = roles.length > 0 || jobTypes.length > 0;

    let matchedLeadIds: string[];
    if (hasTargeting) {
      // Normalize for fuzzy matching: replace hyphens with spaces, collapse multiple spaces
      const normalize = (s: string) => s.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();

      const matchByRole = (lead: any): boolean => {
        if (roles.length === 0) return true;
        const leadRole = normalize(lead.role || "");
        const leadJobTitle = normalize(lead.job_title || "");
        const leadPosition = normalize(lead.position || "");
        return roles.some((r) => {
          const target = normalize(r);
          return leadRole.includes(target) || leadJobTitle.includes(target) || leadPosition.includes(target);
        });
      };

      const matchByJobType = (lead: any): boolean => {
        if (jobTypes.length === 0) return true;
        const leadRole = normalize(lead.role || "");
        const leadSource = normalize(lead.source || "");
        return jobTypes.some((jt) => {
          const target = normalize(jt);
          return leadRole.includes(target) || leadSource.includes(target);
        });
      };

      // Pass 1: match both role AND job type
      matchedLeadIds = scopedLeads.filter((lead) => matchByRole(lead) && matchByJobType(lead)).map((l) => l.id);

      // Pass 2: if zero matches, fall back to role-only (job types are soft preference)
      if (matchedLeadIds.length === 0 && roles.length > 0) {
        console.log(`[START] No leads matched role+jobType, falling back to role-only matching`);
        matchedLeadIds = scopedLeads.filter((lead) => matchByRole(lead)).map((l) => l.id);
      }
    } else {
      matchedLeadIds = scopedLeads.map((l) => l.id);
    }

    if (matchedLeadIds.length === 0) {
      const criteriaParts: string[] = [];
      if (roles.length > 0) criteriaParts.push(`roles [${roles.join(", ")}]`);
      if (jobTypes.length > 0) criteriaParts.push(`job types [${jobTypes.join(", ")}]`);
      const criteria = criteriaParts.length > 0 ? ` (${criteriaParts.join(", ")})` : "";
      res.status(400).json({
        error: `0 leads matched target criteria${criteria} for this email account.`,
      });
      return;
    }

    console.log(`[START] Matched ${matchedLeadIds.length} leads for campaign`);

    try {
      await addLeadsToCampaign(campaignId, matchedLeadIds);
      console.log(`[START] Added ${matchedLeadIds.length} leads to campaign_leads`);
    } catch (e: any) {
      console.log(`[START] addLeadsToCampaign ignored: ${e?.message || e}`);
    }

    let queued = 0;
    const now = new Date();
    console.log(`[START] Processing ${matchedLeadIds.length} leads into queue`);

    for (let i = 0; i < matchedLeadIds.length; i++) {
      const leadId = matchedLeadIds[i];
      const exists = await hasDuplicateQueueEntry(campaignId, leadId, 1);
      if (exists) continue;

      const scheduledAt = new Date(now.getTime() + i * 60000);
      try {
        await addToQueue({
          campaign_id: campaignId,
          lead_id: leadId,
          email_account_id: campaign.email_account_id,
          ai_account_id: null,
          template_id: campaign.default_template_id,
          asset_id: campaign.default_asset_id,
          sequence_number: 1,
          subject: "",
          body: "",
          scheduled_at: scheduledAt.toISOString(),
          status: "scheduled",
          attempt_count: 0,
        });
        queued++;
      } catch (e: any) {
        console.error(`[START] addToQueue failed for lead ${leadId}:`, e?.message || e);
      }
    }

    console.log(`[START] Queued ${queued} items, updating campaign status`);
    const newStatus = queued > 0 ? "active" : "completed";
    const sbAdmin = (await import("../db/supabase-admin")).getSupabaseAdmin();
    await sbAdmin.from("campaigns").update({ status: newStatus, updated_at: new Date().toISOString() }).eq("id", campaignId);

    await logActivity({
      user_id: userId,
      event_type: "campaign_started",
      entity_type: "campaigns",
      entity_id: campaignId,
      metadata: { queued, total_leads: matchedLeadIds.length, targeting: hasTargeting },
    });

    console.log(`[START] Done — sent response`);
    res.json({ success: true, queued, total_leads: matchedLeadIds.length });
  } catch (error) {
    console.error(`[START] Unhandled error:`, error);
    handleDbError(error, res, "Start campaign");
  }
});

// =============================================================================
// POST /:id/process — Generate emails via AI and send via Gmail
// Keyword filtering is applied FIRST; only matching leads are processed.
// NEVER falls back to non-matching leads to satisfy daily_limit.
// =============================================================================
router.post("/:id/process", requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      getCampaignById, getQueueItems, markQueueItemSent, markQueueItemFailed,
      getLeadById, getEmailAccountById, getAiAccountById, getAccountAiConfig,
      getRulesForCampaign, getTemplateById, getAssetById, createEmail,
      logActivity, getAiAccounts,
    } = await import("../db");
    const { getAIProvider } = await import("../ai");
    const { renderTemplate, getLeadVariables } = await import("../templates/engine");
    const { matchRule } = await import("../classification/rules");
    const { decryptData } = await import("../crypto/encryption");
    const { sendEmail } = await import("../queue/sender");
    const { downloadAsset } = await import("../gmail");

    const userId = (req as any).userId;
    const campaignId = req.params.id as string;

    const campaign = await getCampaignById(campaignId);
    if (!campaign) {
      res.status(404).json({ error: "Campaign not found" });
      return;
    }

    if (campaign.status !== "active") {
      res.status(400).json({ error: "Campaign is not active. Start the campaign first." });
      return;
    }

    const dueItems = await getQueueItems(campaignId, "scheduled");
    if (dueItems.length === 0) {
      const sbAdmin = (await import("../db/supabase-admin")).getSupabaseAdmin();
      await sbAdmin.from("campaigns").update({ status: "completed", updated_at: new Date().toISOString() }).eq("id", campaignId);
      res.json({ success: true, processed: 0, queued: 0, message: "No pending leads found to process. Campaign marked as completed." });
      return;
    }

    const emailAccount = await getEmailAccountById(dueItems[0].email_account_id);
    if (!emailAccount) {
      res.status(400).json({ error: "Email account not found" });
      return;
    }

    if (!(emailAccount as any).oauth_credentials_encrypted) {
      res.status(400).json({ error: "Email account not connected or OAuth token expired. Please reconnect your Gmail account." });
      return;
    }

    const campaignDailyLimit = campaign.daily_limit || 50;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayIso = todayStart.toISOString();

    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const sb = getSupabaseAdmin();

    // Account-level: total emails sent today for this email_account_id
    const { count: accountSentToday } = await sb
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("email_account_id", emailAccount.id)
      .gte("sent_at", todayIso)
      .eq("status", "sent");

    if ((accountSentToday || 0) >= 50) {
      console.log(`[QUOTA BLOCKED] Account ${emailAccount.email} reached daily limit (${accountSentToday}/50)`);
      res.status(400).json({
        success: false,
        error: `Account daily limit reached (${accountSentToday}/50). Try again tomorrow.`,
        accountSentToday,
        accountDailyLimit: 50,
      });
      return;
    }

    // Campaign-level: emails sent today for this specific campaign
    const { count: campaignSentToday } = await sb
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .gte("sent_at", todayIso)
      .eq("status", "sent");

    if ((campaignSentToday || 0) >= campaignDailyLimit) {
      console.log(`[QUOTA BLOCKED] Campaign "${campaign.name}" reached daily limit (${campaignSentToday}/${campaignDailyLimit})`);
      res.status(400).json({
        success: false,
        error: `Campaign daily limit reached (${campaignSentToday}/${campaignDailyLimit}). Try again tomorrow.`,
        campaignSentToday,
        campaignDailyLimit,
      });
      return;
    }

    // Budget cap
    const remainingCampaignBudget = campaignDailyLimit - (campaignSentToday || 0);
    const remainingAccountBudget = 50 - (accountSentToday || 0);
    const remainingBudget = Math.min(remainingCampaignBudget, remainingAccountBudget);

    // =========================================================================
    // STEP 1: Fetch ALL uncontacted leads — leads are GLOBAL across all accounts
    //         Uses pagination to handle 10,000+ leads
    // =========================================================================
    const { fetchAllLeads } = await import("../db");
    const baseLeadsQuery = sb
      .from("leads")
      .select("id, email, role, job_title, position, company, engagement_type")
      .eq("user_id", userId)
      .eq("status", "new")
      .neq("email", "__deleted_leads__@system.local")
      .order("created_at", { ascending: true });
    const allLeadsForAccount = await fetchAllLeads(baseLeadsQuery);

    let finalLeadsForAccount = allLeadsForAccount || [];
    console.log(`[PROCESS] Fetched ${finalLeadsForAccount.length} leads (global)`);

    // Filter by engagement_type if campaign specifies one
    if (campaign.engagement_type) {
      finalLeadsForAccount = finalLeadsForAccount.filter((lead: any) => (lead.engagement_type || "job") === campaign.engagement_type);
      console.log(`[PROCESS] After engagement_type filter (${campaign.engagement_type}): ${finalLeadsForAccount.length} leads`);
    }

    // Exclude leads already contacted by THIS email account
    const { data: contactedRows } = await sb
      .from("emails")
      .select("lead_id")
      .eq("email_account_id", emailAccount.id)
      .eq("status", "sent");
    const contactedLeadIds = new Set((contactedRows || []).map((r: any) => r.lead_id));

    const uncontactedLeadIds = finalLeadsForAccount
      .map((r: any) => r.id)
      .filter((id: string) => {
        if (contactedLeadIds.has(id)) {
          const lead = finalLeadsForAccount.find((l: any) => l.id === id);
          console.log(`[SKIPPED: ALREADY CONTACTED] Lead ${id}`);
          return false;
        }
        return true;
      });

    if (uncontactedLeadIds.length === 0) {
      const sbAdmin = (await import("../db/supabase-admin")).getSupabaseAdmin();
      await sbAdmin.from("campaigns").update({ status: "completed", updated_at: new Date().toISOString() }).eq("id", campaignId);
      res.json({ success: true, processed: 0, failed: 0, message: "No uncontacted leads remain. Campaign completed." });
      return;
    }

    // =========================================================================
    // STEP 2: Apply target_keywords + target_roles filtering across title, role, company, industry
    //         Case-insensitive substring matching on: role, job_title, company, email
    //         Slash-separated keywords (e.g. "AI/ML Engineer") are expanded into individual tokens
    // =========================================================================
    const campaignTargetKeywords = campaign.target_keywords;
    let keywordSource: string[] = [];
    if (Array.isArray(campaignTargetKeywords)) {
      keywordSource = campaignTargetKeywords;
    } else if (typeof campaignTargetKeywords === "string" && (campaignTargetKeywords as string).trim().length > 0) {
      const trimmed = (campaignTargetKeywords as string).trim();
      if (trimmed === "{}" || trimmed === "[]") {
        keywordSource = [];
      } else if (trimmed.startsWith("[")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) keywordSource = parsed;
        } catch { keywordSource = []; }
      } else {
        keywordSource = trimmed.split(",");
      }
    }
    const rawKeywords: string[] = [
      ...(Array.isArray(campaign.target_roles) ? campaign.target_roles.flat() : []),
      ...keywordSource,
    ].filter((k): k is string => typeof k === "string" && k.trim().length > 0);

    // Expand slash-separated keywords: "AI/ML Engineer" → ["ai engineer", "ml engineer", "ai", "ml"]
    const SLASH_SYNONYMS: Record<string, string[]> = {
      "ml": ["machine learning"],
      "ai": ["artificial intelligence"],
      "cv": ["computer vision"],
      "nlp": ["natural language processing"],
      "dl": ["deep learning"],
      "ds": ["data science"],
      "da": ["data analysis", "data analytics"],
      "sr": ["site reliability"],
      "sre": ["site reliability engineer"],
      "fe": ["frontend"],
      "be": ["backend"],
      "fs": ["full stack", "full-stack"],
      "devops": ["development operations"],
      "qa": ["quality assurance"],
    };

    const keywords: string[] = [];
    for (const raw of rawKeywords) {
      const trimmed = raw.trim().toLowerCase();
      if (!trimmed) continue;

      if (trimmed.includes("/")) {
        // Split "AI/ML Engineer" → ["ai", "ml engineer"]
        const parts = trimmed.split("/").map(p => p.trim()).filter(Boolean);
        for (const part of parts) {
          // Add the part as-is (e.g. "ai" or "ml engineer")
          if (!keywords.includes(part)) keywords.push(part);
          // Expand known synonyms (e.g. "ml" → "machine learning")
          const baseTerm = part.split(" ")[0]; // first word of the part
          const synonyms = SLASH_SYNONYMS[baseTerm];
          if (synonyms) {
            for (const syn of synonyms) {
              // If part is multi-word like "ml engineer", prepend to syn: "machine learning engineer"
              const prefix = part.slice(baseTerm.length).trim();
              const expanded = prefix ? `${syn} ${prefix}` : syn;
              if (!keywords.includes(expanded)) keywords.push(expanded);
            }
          }
        }
      } else {
        if (!keywords.includes(trimmed)) keywords.push(trimmed);
      }
    }

    console.log(`[KEYWORDS] Expanded keywords: [${keywords.join(", ")}]`);

    // Normalize keywords for fuzzy matching (replace hyphens with spaces)
    const normalizedKeywords = keywords.map((kw) => kw.replace(/[-_]/g, " ").replace(/\s+/g, " ").trim());
    console.log(`[KEYWORDS] Normalized keywords: [${normalizedKeywords.join(", ")}]`);

    const matchingLeadIds: string[] = [];

    if (keywords.length > 0) {
      // Fetch full lead records for keyword matching — NO limit, all uncontacted leads
      const { data: leadRows } = await sb
        .from("leads")
        .select("id, email, role, company, source, domain, job_title, position, metadata, engagement_type")
        .in("id", uncontactedLeadIds);

      console.log(`[FILTER AUDIT] Total DB Leads Checked: ${(leadRows || []).length} | Keywords: [${normalizedKeywords.join(", ")}]`);

      for (const lead of leadRows || []) {
        // Normalize for fuzzy matching: replace hyphens with spaces, collapse multiple spaces
        const norm = (s: string) => (s || "").toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
        const leadRole = norm(lead.role);
        const leadJobTitle = norm((lead as any).job_title);
        const leadPosition = norm((lead as any).position);
        const leadCompany = norm(lead.company);
        const leadEmail = norm(lead.email);
        const leadIndustry = norm(lead.source || (lead as any).domain);
        const leadMetadataIndustry = norm(((lead.metadata as Record<string, unknown>)?.industry as string) || "");

        const matchedKeywords: string[] = [];
        for (const kw of normalizedKeywords) {
          if (kw.length === 0) continue;
          if (
            leadRole.includes(kw) ||
            leadJobTitle.includes(kw) ||
            leadPosition.includes(kw) ||
            leadCompany.includes(kw) ||
            leadEmail.includes(kw) ||
            leadIndustry.includes(kw) ||
            leadMetadataIndustry.includes(kw)
          ) {
            matchedKeywords.push(kw);
          }
        }

        if (matchedKeywords.length > 0) {
          matchingLeadIds.push(lead.id);
          console.log(`[FILTER MATCH] Lead ${lead.email} (${(lead as any).job_title || lead.role || ""}) - matched: ${matchedKeywords.join(", ")}`);
        } else {
          console.log(`[SKIPPED: KEYWORD MISMATCH] Lead ${lead.email} (${(lead as any).job_title || lead.role || ""})`);
        }
      }
    } else {
      // No keywords set — all uncontacted leads match
      matchingLeadIds.push(...uncontactedLeadIds);
    }

    console.log(`[FILTER AUDIT] Total Matched: ${matchingLeadIds.length} | Total DB Leads Checked: ${finalLeadsForAccount.length}`);

    // =========================================================================
    // STEP 3: Cap to processableLeads — NEVER fallback to non-matching leads
    // =========================================================================
    const processableLeadIds = matchingLeadIds.slice(0, remainingBudget);
    console.log(`[FILTER RESULT] Total leads matching [${normalizedKeywords.join(", ")}]: ${matchingLeadIds.length}. Budget cap: ${remainingBudget}. Processing: ${processableLeadIds.length}`);

    if (processableLeadIds.length === 0) {
      const criteria = normalizedKeywords.length > 0 ? ` matching keywords [${normalizedKeywords.join(", ")}]` : "";
      const sbAdmin = (await import("../db/supabase-admin")).getSupabaseAdmin();
      await sbAdmin.from("campaigns").update({ status: "completed", updated_at: new Date().toISOString() }).eq("id", campaignId);
      res.status(400).json({
        success: false,
        error: `0 leads${criteria} available for processing. ${matchingLeadIds.length} matched but exceeded budget.`,
        matchedCount: matchingLeadIds.length,
        budgetCap: remainingBudget,
      });
      return;
    }

    // =========================================================================
    // STEP 4: Build queue items from the matched leads (link to existing queue entries)
    // =========================================================================
    const processableSet = new Set(processableLeadIds);
    const queueLeadMap = new Map<string, any>();
    for (const item of dueItems) {
      if (processableSet.has(item.lead_id) && !queueLeadMap.has(item.lead_id)) {
        queueLeadMap.set(item.lead_id, item);
      }
    }

    // For leads without existing queue entries, create temporary queue items
    const itemsToProcess: { queueItem: any; leadId: string }[] = [];
    for (const leadId of processableLeadIds) {
      const existing = queueLeadMap.get(leadId);
      if (existing) {
        itemsToProcess.push({ queueItem: existing, leadId });
      } else {
        // Create a virtual queue item for leads not yet in the queue
        itemsToProcess.push({
          queueItem: {
            id: `virtual-${leadId}`,
            lead_id: leadId,
            campaign_id: campaignId,
            email_account_id: emailAccount.id,
            ai_account_id: null,
            subject: "",
            body: "",
            sequence_number: 1,
            thread_id: null,
          },
          leadId,
        });
      }
    }

    // =========================================================================
    // STEP 5: Process ONLY the keyword-matching leads within budget
    // =========================================================================
    let effectiveAiAccountId = itemsToProcess[0]?.queueItem.ai_account_id;
    if (!effectiveAiAccountId) {
      const config = await getAccountAiConfig(emailAccount.id);
      if (config) effectiveAiAccountId = config.ai_account_id;
    }
    if (!effectiveAiAccountId) {
      const aiAccounts = await getAiAccounts(userId);
      if (aiAccounts.length > 0) {
        effectiveAiAccountId = aiAccounts[0].id;
        console.log(`[CAMPAIGN PROCESS] Fallback: using first AI account ${effectiveAiAccountId} for user ${userId}`);
      }
    }

    // Final fallback: check if GEMINI_API_KEY exists in env (no AI account needed)
    const hasEnvApiKey = !!(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
    if (!effectiveAiAccountId && hasEnvApiKey) {
      console.log('[CAMPAIGN PROCESS] No AI account in DB. Using GEMINI_API_KEY from environment variables.');
    } else if (!effectiveAiAccountId) {
      console.error('[CAMPAIGN PROCESS] No AI account found AND no GEMINI_API_KEY in env. Gemini generation will be skipped.');
    }

    let processed = 0;
    let failed = 0;
    let limitReached = false;
    const errors: string[] = [];
    const errorDetails: { lead: string; message: string; code?: string; helpUrl?: string }[] = [];

    for (const { queueItem: item, leadId } of itemsToProcess) {
      if (processed >= remainingBudget) {
        limitReached = true;
        break;
      }

      const lead = await getLeadById(leadId);
      if (!lead) {
        if (item.id && !item.id.startsWith("virtual-")) {
          await markQueueItemFailed(item.id, "Lead not found");
        }
        console.log(`[Lead] ${leadId} — SKIPPED: Lead not found`);
        failed++;
        continue;
      }

      console.log(`\n[Lead] Processing ${lead.name || lead.email} (${lead.role || "no role"} at ${lead.company || "unknown company"})`);
      console.log(`[Job Analysis] Extracting requirements...`);
      console.log(`[Job Analysis] Role: ${lead.role || "N/A"} | Company: ${lead.company || "N/A"} | URL: ${lead.job_url || "N/A"}`);
      console.log(`[Knowledge] Searching uploaded documents...`);

      let classification = {
        opportunity_type: lead.opportunity_type as string,
        category: lead.category as string,
        confidence: lead.classification_confidence || 0,
        reason: "from database",
      };

      if (lead.status === "new" || lead.status === "pending") {
        let aiProvider = null;
        if (effectiveAiAccountId) {
          const aiAccount = await getAiAccountById(effectiveAiAccountId);
          if (aiAccount?.api_key_encrypted) {
            const apiKey = decryptData(aiAccount.api_key_encrypted);
            aiProvider = getAIProvider(apiKey, aiAccount.model);
          }
        } else if (hasEnvApiKey) {
          aiProvider = getAIProvider();
        }
        if (aiProvider) {
          try {
            classification = await aiProvider.classifyLead({
              lead: {
                email: lead.email, name: lead.name, company: lead.company,
                role: lead.role, job_url: lead.job_url, source: lead.source,
              },
            });
          } catch (err: any) {
            console.error(`[PROCESS] AI classification failed for lead ${lead.email}:`, err.message);
          }
        }
      }

      const rules = await getRulesForCampaign(campaignId);
      const matchedRule = matchRule(rules, classification as never);

      let templateId = matchedRule?.template_id || campaign.default_template_id;
      let assetId = matchedRule?.asset_id || campaign.default_asset_id;
      let finalSubject = item.subject || "Outreach";
      let finalBody = item.body || "";

      if (templateId) {
        try {
          const template = await getTemplateById(templateId);
          if (template) {
            const vars = getLeadVariables(lead);
            finalSubject = renderTemplate(template.subject_template, vars);
            finalBody = renderTemplate(template.body_template, vars);
          }
        } catch (templateErr) {
          console.error(`[process] Template rendering failed for lead ${lead.id}, using raw defaults:`, templateErr);
        }
      }

      let assetContent: { name: string; content?: string } | undefined;
      let allAttachments: import("../gmail").GmailAttachment[] = [];
      let senderName: string | null = null;

if (assetId) {
            const asset = await getAssetById(assetId);
            if (asset) {
              assetContent = { name: asset.name, content: asset.description || undefined };
              senderName = extractSenderName(asset.name, asset.description, emailAccount.email);
              const brokenPath = !asset.storage_path || asset.storage_path.startsWith("local/");
              if (brokenPath) {
                console.warn(`[ASSET BROKEN] Asset "${asset.name}" has invalid storage_path="${asset.storage_path}". File was never uploaded to storage. Skipping attachment.`);
              } else if (asset.original_filename) {
                const downloaded = await downloadAsset(
                  asset.storage_path,
                  asset.original_filename,
                  asset.mime_type || "application/octet-stream"
                );
                if (downloaded) {
                  allAttachments.push(downloaded);
                  console.log(`[ASSET OK] Attached "${asset.name}" (${asset.original_filename}, ${asset.mime_type})`);
                } else {
                  console.warn(`[ASSET SKIP] Could not download asset "${asset.name}" from storage_path="${asset.storage_path}".`);
                }
              }
            }
          }

      const campaignAttachmentIds: string[] = (campaign as any).attached_asset_ids || [];
      for (const attId of campaignAttachmentIds) {
        if (attId === assetId) continue;
        const attAsset = await getAssetById(attId);
        if (!attAsset) continue;
        const brokenPath = !attAsset.storage_path || attAsset.storage_path.startsWith("local/");
        if (brokenPath) {
          console.warn(`[ASSET BROKEN] Additional asset "${attAsset.name}" has invalid storage_path="${attAsset.storage_path}". Skipping.`);
        } else if (attAsset.original_filename) {
          const downloaded = await downloadAsset(
            attAsset.storage_path,
            attAsset.original_filename,
            attAsset.mime_type || "application/octet-stream"
          );
          if (downloaded) {
            allAttachments.push(downloaded);
          } else {
            console.warn(`[ATTACHMENT SKIP]: Asset ${attId} ("${attAsset.original_filename}") could not be downloaded.`);
          }
        }
      }

      // Gemini generation — wrapped in try/catch to skip individual leads on failure
      if (!senderName) {
        for (const attId of campaignAttachmentIds) {
          const attSrc = await getAssetById(attId);
          if (attSrc) {
            senderName = extractSenderName(attSrc.name, attSrc.description, emailAccount.email);
            if (senderName) break;
          }
        }
      }
      if (!senderName) senderName = extractSenderName(null, null, emailAccount.email);

      const aiAccountIdForGen = effectiveAiAccountId || item.ai_account_id;
      const shouldGenerate = (!item.subject || !item.body);
      if (shouldGenerate) {
        try {
          let aiProvider = null;
          let model = "gemini-1.5-flash";
          if (aiAccountIdForGen) {
            const aiAccount = await getAiAccountById(aiAccountIdForGen);
            if (aiAccount?.api_key_encrypted) {
              const apiKey = decryptData(aiAccount.api_key_encrypted);
              model = aiAccount.model || model;
              aiProvider = getAIProvider(apiKey, aiAccount.model);
            }
          } else if (hasEnvApiKey) {
            aiProvider = getAIProvider();
          }
          if (aiProvider) {
            const customPrompt = campaign.custom_prompt || campaign.description || "Write a polite, personalized B2B outreach email";
            console.log(`[Generation] Creating personalized email for ${lead.email}...`);
            const generated = await aiProvider.generateEmail({
              lead: { email: lead.email, name: lead.name, company: lead.company, role: lead.role, job_url: lead.job_url },
              classification: classification as never,
              template: { subject: finalSubject, body: finalBody },
              asset: assetContent,
              custom_prompt: customPrompt,
              engagement_type: campaign.engagement_type || "job",
              sender_name: senderName || undefined,
            });
            finalSubject = generated.subject || finalSubject;
            finalBody = generated.body || finalBody;
            if (generated.job_analysis) {
              console.log(`[Job Analysis] ${generated.job_analysis}`);
            }
            if (generated.knowledge_matches) {
              console.log(`[Knowledge] ${generated.knowledge_matches}`);
            }
            if (generated.confidence) {
              console.log(`[Match] Relevance score: ${Math.round(generated.confidence * 100)}%`);
            }
          } else {
            console.warn(`[Generation] No AI provider available for ${lead.email}. Skipping.`);
          }
        } catch (genErr: any) {
          console.error(`[Generation] FAILED for ${lead.email}: ${genErr.message || genErr}`);
          if (item.id && !item.id.startsWith("virtual-")) {
            await markQueueItemFailed(item.id, `Email generation failed: ${genErr.message || genErr}`);
          }
          failed++;
          errors.push(`Lead ${lead.email}: Email generation failed - ${genErr.message || genErr}`);
          errorDetails.push({ lead: lead.email, message: `Email generation failed: ${genErr.message || genErr}` });
          continue;
        }
      }

      console.log('[GEMINI EMAIL OUT]:', { subject: finalSubject, bodyLength: finalBody?.length, leadEmail: lead.email });

      if (!finalBody || finalBody.trim().length < 20) {
        console.warn(`[Generation] Empty/invalid body for ${lead.email} (${(finalBody || "").length} chars). Skipping.`);
        if (item.id && !item.id.startsWith("virtual-")) {
          await markQueueItemFailed(item.id, "Generated body too short");
        }
        failed++;
        errors.push(`Lead ${lead.email}: Generated body too short (${(finalBody || "").length} chars)`);
        errorDetails.push({ lead: lead.email, message: "Generated body too short" });
        continue;
      }

      console.log(`[Queue] Added to sending queue`);
      console.log(`[Send] Sending via Gmail account ${emailAccount.email}...`);

      const recipientName = lead.name || lead.email.split("@")[0];
      const sendResult = await sendEmail({
        emailAccountId: emailAccount.id,
        to: lead.email,
        subject: finalSubject,
        body: finalBody,
        threadId: item.thread_id || undefined,
        attachments: allAttachments.length > 0 ? allAttachments : undefined,
      });

      if (sendResult.success) {
        console.log(`[Send] Success — ${lead.email}`);
        if (item.id && !item.id.startsWith("virtual-")) {
          await markQueueItemSent(item.id, sendResult.messageId || "", sendResult.threadId);
        }

        try {
          await createEmail({
            campaign_id: campaignId,
            lead_id: lead.id,
            email_account_id: emailAccount.id,
            recipient_email: lead.email,
            recipient_name: recipientName,
            sequence_number: item.sequence_number,
            provider_message_id: sendResult.messageId,
            thread_id: sendResult.threadId,
            subject: finalSubject,
            body: finalBody,
            status: "sent",
          });
        } catch (emailLogErr) {
          console.error(`[process] Failed to log email for lead ${lead.id}:`, emailLogErr);
        }

        await logActivity({
          user_id: userId,
          event_type: "email_sent",
          entity_type: "campaigns",
          entity_id: campaignId,
          metadata: { lead_id: lead.id, recipient_email: lead.email, provider_message_id: sendResult.messageId },
        });

        // Schedule follow-ups if enabled for this campaign
        if (campaign.followup_enabled && campaign.followup_delay_days && campaign.max_followups && campaign.max_followups > 0) {
          try {
            const { scheduleFollowups } = await import("../followups");
            await scheduleFollowups(campaignId, lead.id, emailAccount.id, null, {
              followupDelayDays: campaign.followup_delay_days,
              maxFollowups: campaign.max_followups,
              initialEmailSentAt: new Date().toISOString(),
            });
            console.log(`[PROCESS] Scheduled follow-ups for lead ${lead.email} (days: ${campaign.followup_delay_days}, max: ${campaign.max_followups})`);
          } catch (fuErr: any) {
            console.error(`[PROCESS] Failed to schedule follow-ups for lead ${lead.id}:`, fuErr.message);
          }
        }

        processed++;
      } else {
        console.log(`[Send] FAILED — ${lead.email}: ${sendResult.error || "Unknown error"}`);
        const errorMsg = sendResult.error || "Send failed";
        if (item.id && !item.id.startsWith("virtual-")) {
          await markQueueItemFailed(item.id, errorMsg);
        }

        await createEmail({
          campaign_id: campaignId,
          lead_id: lead.id,
          email_account_id: emailAccount.id,
          recipient_email: lead.email,
          recipient_name: recipientName,
          sequence_number: item.sequence_number,
          provider_message_id: null,
          thread_id: null,
          subject: finalSubject,
          body: finalBody,
          status: "failed",
        }).catch(() => {});

        await logActivity({
          user_id: userId,
          event_type: "email_failed",
          entity_type: "campaigns",
          entity_id: campaignId,
          metadata: {
            lead_id: lead.id,
            lead_email: lead.email,
            error: errorMsg,
            error_code: sendResult.errorCode,
            error_help_url: sendResult.errorHelpUrl,
          },
        }).catch(() => {});

        errors.push(`Lead ${lead.email}: ${errorMsg}`);
        errorDetails.push({
          lead: lead.email,
          message: errorMsg,
          code: sendResult.errorCode,
          helpUrl: sendResult.errorHelpUrl,
        });
        failed++;
      }
    }

    // Update campaign status based on what happened — ALWAYS runs
    try {
      const newStatus = limitReached ? "paused" : "completed";
      const { error: statusErr } = await (await import("../db/supabase-admin")).getSupabaseAdmin()
        .from("campaigns")
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq("id", campaignId);
      if (statusErr) {
        console.error(`[PROCESS] Failed to update campaign status via Supabase:`, statusErr.message);
      } else {
        console.log(`[PROCESS] Campaign status set to: ${newStatus}`);
      }
    } catch (statusErr: any) {
      console.error(`[PROCESS] Failed to update campaign status:`, statusErr.message);
    }

    res.json({
      success: true,
      processed,
      failed,
      limitReached,
      matchedKeywords: keywords,
      totalMatching: matchingLeadIds.length,
      accountSentToday: (accountSentToday || 0) + processed,
      accountDailyLimit: 50,
      campaignSentToday: (campaignSentToday || 0) + processed,
      campaignDailyLimit,
      errors: errors.length > 0 ? errors : undefined,
      errorDetails: errorDetails.length > 0 ? errorDetails : undefined,
    });
  } catch (error) {
    console.error("[PROCESS CAMPAIGN FATAL ERROR]:", error);
    handleDbError(error, res, "Process campaign");
  }
});

// =============================================================================
// POST /:id/process-followups — Generate and send follow-up emails via Gemini
// =============================================================================
router.post("/:id/process-followups", requireAuth, async (req: Request, res: Response) => {
  try {
    const {
      getCampaignById, getLeads, getEmailAccountById, getAiAccountById,
      getAccountAiConfig, createEmail, logActivity, getLeadById, getAiAccounts,
      getAssetById,
    } = await import("../db");
    const { getAIProvider } = await import("../ai");
    const { decryptData } = await import("../crypto/encryption");
    const { sendEmail } = await import("../queue/sender");
    const { downloadAsset } = await import("../gmail");

    const userId = (req as any).userId;
    const campaignId = req.params.id as string;

    const campaign = await getCampaignById(campaignId);
    if (!campaign) {
      res.status(404).json({ error: "Campaign not found" });
      return;
    }

    if (!campaign.followup_enabled) {
      res.json({ success: true, processed: 0, message: "Follow-ups disabled for this campaign" });
      return;
    }

    const delayDays = campaign.followup_delay_days || 3;
    const maxFollowups = campaign.max_followups || 2;

    // Extract sender name from campaign assets
    let senderName: string | null = null;
    const senderAssetId = campaign.default_asset_id || ((campaign as any).attached_asset_ids || [])[0];
    if (senderAssetId) {
      const senderAsset = await getAssetById(senderAssetId);
      if (senderAsset) senderName = extractSenderName(senderAsset.name, senderAsset.description, null);
    }

    // Load campaign attachments for follow-up emails
    const followupAttachments: any[] = [];
    const campaignAttachmentIds: string[] = (campaign as any).attached_asset_ids || [];
    for (const attId of campaignAttachmentIds) {
      const attAsset = await getAssetById(attId);
      if (!attAsset) continue;
      if (!attAsset.storage_path || attAsset.storage_path.startsWith("local/")) continue;
      if (!attAsset.original_filename) continue;
      const downloaded = await downloadAsset(attAsset.storage_path, attAsset.original_filename, attAsset.mime_type || "application/octet-stream");
      if (downloaded) followupAttachments.push(downloaded);
    }

    // Find sent emails older than followup_delay_days with no reply
    const sb = (await import("../db/supabase-admin")).getSupabaseAdmin();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - delayDays);

    const { data: sentEmails } = await sb
      .from("emails")
      .select("id, lead_id, email_account_id, subject, body, thread_id, sent_at, campaign_id")
      .eq("campaign_id", campaignId)
      .eq("status", "sent")
      .lte("sent_at", cutoffDate.toISOString())
      .order("sent_at", { ascending: true });

    if (!sentEmails || sentEmails.length === 0) {
      res.json({ success: true, processed: 0, message: "No emails eligible for follow-up" });
      return;
    }

    // Get existing followup counts per lead
    const leadIds = [...new Set(sentEmails.map((e: any) => e.lead_id))];
    const { data: existingFollowups } = await sb
      .from("followups")
      .select("lead_id, sequence")
      .in("lead_id", leadIds)
      .eq("campaign_id", campaignId)
      .eq("status", "sent");

    const followupCounts: Record<string, number> = {};
    for (const f of existingFollowups || []) {
      followupCounts[f.lead_id] = Math.max(followupCounts[f.lead_id] || 0, f.sequence);
    }

    // Get leads that have replied (to skip)
    const { data: repliedLeads } = await sb
      .from("replies")
      .select("lead_id")
      .in("lead_id", leadIds);
    const repliedLeadIds = new Set((repliedLeads || []).map((r: any) => r.lead_id));

    let processed = 0;
    let failed = 0;
    const errors: string[] = [];

    // Group by lead to process only the most recent sent email per lead
    const leadEmailMap = new Map<string, any>();
    for (const email of sentEmails) {
      if (!repliedLeadIds.has(email.lead_id)) {
        leadEmailMap.set(email.lead_id, email);
      }
    }

    for (const [leadId, sentEmail] of leadEmailMap) {
      const currentCount = followupCounts[leadId] || 0;
      if (currentCount >= maxFollowups) continue;

      const lead = await getLeadById(leadId);
      if (!lead) continue;

      const emailAccount = await getEmailAccountById(sentEmail.email_account_id);
      if (!emailAccount || emailAccount.status !== "connected") continue;

      // Get AI account for follow-up generation
      let aiAccountId = campaign.email_account_id
        ? (await getAccountAiConfig(campaign.email_account_id))?.ai_account_id
        : null;
      if (!aiAccountId) {
        const config = await getAccountAiConfig(sentEmail.email_account_id);
        if (config) aiAccountId = config.ai_account_id;
      }
      if (!aiAccountId) {
        const aiAccounts = await getAiAccounts(userId);
        if (aiAccounts.length > 0) aiAccountId = aiAccounts[0].id;
      }

      const firstName = lead.first_name || lead.name?.split(" ")[0] || "there";
      const followupSequence = currentCount + 1;
      let subject = "";
      let body = "";

      // Resolve AI provider: DB account first, then env fallback
      let followupAiProvider = null;
      if (aiAccountId) {
        const aiAccount = await getAiAccountById(aiAccountId);
        if (aiAccount?.api_key_encrypted) {
          const apiKey = decryptData(aiAccount.api_key_encrypted);
          followupAiProvider = getAIProvider(apiKey, aiAccount.model);
        }
      } else if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0) {
        followupAiProvider = getAIProvider();
      }

      if (followupAiProvider) {
          try {
            const followupPrompt = campaign.custom_prompt || "Write a polite, personalized B2B follow-up email";
            console.log('[CAMPAIGN ROUTE]: Passing prompt to generateEmail (follow-up):', followupPrompt);
            console.log('[CAMPAIGN EXEC] Calling generateEmail for:', lead.email);
            const generated = await followupAiProvider.generateEmail({
              lead: { email: lead.email, name: lead.name, company: lead.company, role: lead.role, job_url: lead.job_url },
              classification: {
                opportunity_type: "general_outreach",
                category: "other",
                confidence: 0.5,
                reason: "follow-up",
              },
              template: {
                subject: `Following up - ${sentEmail.subject}`,
                body: `Hi ${firstName},\n\nI'm following up on my previous email regarding ${sentEmail.subject}. I understand you're busy, but I'd love to hear your thoughts.\n\nBest regards`,
              },
              asset: undefined,
              custom_prompt: followupPrompt,
              engagement_type: campaign.engagement_type || "job",
              is_followup: true,
              original_subject: sentEmail.subject,
              original_body: sentEmail.body,
              followup_sequence: followupSequence,
              sender_name: senderName || undefined,
            });
            subject = generated.subject || `Follow-up #${followupSequence}: ${sentEmail.subject}`;
            body = generated.body || `Hi ${firstName},\n\nFollowing up on my previous note about "${sentEmail.subject}". I'd love to connect when you have a moment.\n\nBest regards`;
          } catch (aiErr: any) {
            console.error(`[GEMINI ERROR] Failed to generate follow-up for lead ${lead.email}:`, aiErr.message || aiErr);
            subject = `Follow-up #${followupSequence}: ${sentEmail.subject}`;
            body = `Hi ${firstName},\n\nI'm following up on my previous email regarding "${sentEmail.subject}". I understand you're busy, but I'd love to hear your thoughts when you have a moment.\n\nBest regards`;
          }
      } else {
        subject = `Follow-up #${followupSequence}: ${sentEmail.subject}`;
        body = `Hi ${firstName},\n\nI'm following up on my previous email regarding "${sentEmail.subject}". I understand you're busy, but I'd love to hear your thoughts when you have a moment.\n\nBest regards`;
      }

      const result = await sendEmail({
        emailAccountId: sentEmail.email_account_id,
        to: lead.email,
        subject,
        body,
        threadId: sentEmail.thread_id || undefined,
        attachments: followupAttachments.length > 0 ? followupAttachments : undefined,
      });

      if (result.success) {
        try {
          await createEmail({
            campaign_id: campaignId,
            lead_id: leadId,
            email_account_id: sentEmail.email_account_id,
            recipient_email: lead.email,
            recipient_name: lead.name || firstName,
            sequence_number: followupSequence + 1,
            provider_message_id: result.messageId,
            thread_id: result.threadId,
            subject,
            body,
            status: "sent",
          });
        } catch (emailLogErr) {
          console.error(`[process-followups] Failed to log email for lead ${leadId}:`, emailLogErr);
        }

        try {
          await sb.from("followups").insert({
            campaign_id: campaignId,
            lead_id: leadId,
            email_account_id: sentEmail.email_account_id,
            ai_account_id: aiAccountId,
            sequence: followupSequence,
            scheduled_at: new Date().toISOString(),
            status: "sent",
            sent_at: new Date().toISOString(),
          });
        } catch (followupLogErr) {
          console.error(`[process-followups] Failed to log followup for lead ${leadId}:`, followupLogErr);
        }

        await logActivity({
          user_id: userId,
          event_type: "followup_sent",
          entity_type: "campaigns",
          entity_id: campaignId,
          metadata: { lead_id: leadId, sequence: followupSequence },
        });

        processed++;
      } else {
        errors.push(`Follow-up to ${lead.email}: ${result.error}`);
        failed++;
      }
    }

    res.json({
      success: true,
      processed,
      failed,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    handleDbError(error, res, "Process follow-ups");
  }
});

export default router;
