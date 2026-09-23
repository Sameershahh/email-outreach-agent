import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { handleDbError, stripSensitive } from "./_helpers";

const router = Router();

router.get("/accounts", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getAiAccounts } = await import("../db");
    const accounts = await getAiAccounts((req as any).userId);
    res.json({ success: true, accounts: (accounts || []).map(stripSensitive) });
  } catch (error) {
    handleDbError(error, res, "Get ai accounts");
  }
});

router.post("/accounts", requireAuth, async (req: Request, res: Response) => {
  try {
    const { createAiAccount } = await import("../db");
    const { encryptData } = await import("../crypto/encryption");
    const { api_key, ...accountData } = req.body;
    if (api_key) {
      accountData.api_key_encrypted = encryptData(api_key);
    }
    accountData.status = "connected";
    const account = await createAiAccount((req as any).userId, accountData);
    res.json({ success: true, account: stripSensitive(account) });
  } catch (error) {
    handleDbError(error, res, "Create ai account");
  }
});

router.patch("/accounts", requireAuth, async (req: Request, res: Response) => {
  try {
    const { updateAiAccount } = await import("../db");
    const { encryptData } = await import("../crypto/encryption");
    const { id, api_key, ...updates } = req.body;
    if (!id) {
      res.status(400).json({ error: "Account ID required" });
      return;
    }
    if (api_key) {
      updates.api_key_encrypted = encryptData(api_key);
    }
    const account = await updateAiAccount(id, updates);
    res.json({ success: true, account: stripSensitive(account) });
  } catch (error) {
    handleDbError(error, res, "Update ai account");
  }
});

router.delete("/accounts", requireAuth, async (req: Request, res: Response) => {
  try {
    const { deleteAiAccount } = await import("../db");
    const id = req.query.id as string;
    if (!id) {
      res.status(400).json({ error: "Account ID required" });
      return;
    }
    await deleteAiAccount(id);
    res.json({ success: true });
  } catch (error) {
    handleDbError(error, res, "Delete ai account");
  }
});

router.post("/generate-email", requireAuth, async (req: Request, res: Response) => {
  try {
    const { lead_id, campaign_id, email_account_id, ai_account_id, subject, body: emailBody } = req.body;

    const { getAIProvider } = await import("../ai");
    const {
      getLeadById, getCampaignById, getEmailAccountById, getAiAccountById,
      getAccountAiConfig, getRulesForCampaign, logActivity, addToQueue, getTemplateById, updateLead, getAssetById,
    } = await import("../db");
    const { renderTemplate, getLeadVariables } = await import("../templates/engine");
    const { matchRule } = await import("../classification/rules");
    const { decryptData } = await import("../crypto/encryption");

    const lead = await getLeadById(lead_id);
    if (!lead) { res.status(404).json({ error: "Lead not found" }); return; }

    const campaign = await getCampaignById(campaign_id);
    if (!campaign) { res.status(404).json({ error: "Campaign not found" }); return; }

    const emailAccount = await getEmailAccountById(email_account_id);
    if (!emailAccount) { res.status(404).json({ error: "Email account not found" }); return; }

    let effectiveAiAccountId = ai_account_id;
    if (!effectiveAiAccountId) {
      const config = await getAccountAiConfig(email_account_id);
      if (config) effectiveAiAccountId = config.ai_account_id;
    }

    let classification = {
      opportunity_type: lead.opportunity_type as string,
      category: lead.category as string,
      confidence: lead.classification_confidence || 0,
      reason: "from database",
    };

    if (lead.status === "new" || lead.status === "pending") {
      const aiAccount = effectiveAiAccountId ? await getAiAccountById(effectiveAiAccountId) : null;
      if (aiAccount?.api_key_encrypted) {
        try {
          const apiKey = decryptData(aiAccount.api_key_encrypted);
          const aiProvider = getAIProvider(apiKey, aiAccount.model);
          classification = await aiProvider.classifyLead({
            lead: {
              email: lead.email, name: lead.name, company: lead.company,
              role: lead.role, job_url: lead.job_url, source: lead.source,
            },
          });
          await updateLead(lead.id, {
            opportunity_type: classification.opportunity_type as never,
            category: classification.category as never,
            classification_confidence: classification.confidence,
            status: "classified",
          });
        } catch { /* AI unavailable */ }
      }
    }

    const rules = await getRulesForCampaign(campaign_id);
    const matchedRule = matchRule(rules, classification as never);

    let templateId = matchedRule?.template_id || campaign.default_template_id;
    let assetId = matchedRule?.asset_id || campaign.default_asset_id;
    let finalSubject = subject || "Outreach";
    let finalBody = emailBody || "";

    if (templateId) {
      const template = await getTemplateById(templateId);
      if (template) {
        const vars = getLeadVariables(lead);
        finalSubject = renderTemplate(template.subject_template, vars);
        finalBody = renderTemplate(template.body_template, vars);
      }
    }

    let assetContent: { name: string; content?: string } | undefined;
    if (assetId) {
      const asset = await getAssetById(assetId);
      if (asset) {
        assetContent = { name: asset.name, content: asset.description || undefined };
      }
    }

    // Extract sender name from asset or email account
    let senderName: string | null = null;
    if (assetContent) {
      const dashMatch = assetContent.name.match(/^(.+?)\s*-\s*(Resume|CV|Cover\s*Letter)/i);
      if (dashMatch) senderName = dashMatch[1].trim();
      else {
        const cleaned = assetContent.name.replace(/\.(pdf|docx?|txt)$/i, "").trim();
        if (cleaned.length > 2 && cleaned.length < 60) senderName = cleaned;
      }
    }
    if (!senderName && emailAccount?.email) senderName = emailAccount.email.split("@")[0];

    if (effectiveAiAccountId && (!subject || !emailBody)) {
      const aiAccount = await getAiAccountById(effectiveAiAccountId);
      if (aiAccount?.api_key_encrypted) {
        try {
          const apiKey = decryptData(aiAccount.api_key_encrypted);
          const aiProvider = getAIProvider(apiKey, aiAccount.model);
          const generated = await aiProvider.generateEmail({
            lead: {
              email: lead.email,
              name: lead.name,
              first_name: lead.first_name,
              last_name: lead.last_name,
              company: lead.company,
              role: lead.role,
              job_url: lead.job_url,
              location: lead.location,
              source: lead.source,
              linkedin_url: lead.linkedin_url,
              company_url: lead.company_url,
              notes: (lead as any).notes,
              metadata: lead.metadata,
            },
            classification: classification as never,
            template: { subject: finalSubject, body: finalBody },
            asset: assetContent,
            sender_name: senderName || undefined,
          });
          finalSubject = generated.subject;
          finalBody = generated.body;
        } catch { /* AI unavailable */ }
      }
    }

    await logActivity({
      user_id: (req as any).userId,
      event_type: "email_generated",
      entity_type: "leads",
      entity_id: lead_id,
      metadata: { campaign_id, email_account_id },
    });

    res.json({
      success: true,
      email: {
        subject: finalSubject, body: finalBody, lead_id, campaign_id,
        email_account_id, ai_account_id: effectiveAiAccountId,
        template_id: templateId, asset_id: assetId,
      },
    });
  } catch (error) {
    handleDbError(error, res, "Generate email");
  }
});

export default router;
