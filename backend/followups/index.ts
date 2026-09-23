import { getSupabaseAdmin } from "../db/supabase-admin";
import { sendEmail } from "../queue/sender";
import { logActivity } from "../db";
import { FOLLOWUP_INTERVALS } from "../../shared/constants";

// =============================================================================
// scheduleFollowups — Create follow-up records after an initial email is sent
// Uses ABSOLUTE days from initial email sent time (e.g., Day 4, Day 9)
// =============================================================================

export async function scheduleFollowups(
  campaignId: string,
  leadId: string,
  emailAccountId: string,
  aiAccountId: string | null,
  options: {
    followupDelayDays?: number;
    maxFollowups?: number;
    initialEmailSentAt?: string; // ISO timestamp of when the initial email was sent
  } = {}
): Promise<void> {
  const sb = getSupabaseAdmin();
  const maxFollowups = options.maxFollowups ?? 2;
  
  // Use default intervals from shared constants
  const defaultIntervals = [
    FOLLOWUP_INTERVALS.followup_1_days,
    FOLLOWUP_INTERVALS.followup_2_days,
  ];
  
  // Use absolute days from initial email sent time
  const intervals = defaultIntervals.slice(0, maxFollowups);

  if (maxFollowups <= 0) return;

  // Check if follow-ups are already scheduled for this lead+campaign
  const { data: existing } = await sb
    .from("followups")
    .select("id")
    .eq("campaign_id", campaignId)
    .eq("lead_id", leadId)
    .eq("status", "scheduled")
    .limit(1);

  if (existing && existing.length > 0) return;

  // Use provided sent_at time or default to now
  const baseTime = options.initialEmailSentAt ? new Date(options.initialEmailSentAt) : new Date();

  for (let i = 0; i < intervals.length; i++) {
    const scheduledAt = new Date(baseTime);
    scheduledAt.setDate(scheduledAt.getDate() + intervals[i]);

    await sb.from("followups").insert({
      campaign_id: campaignId,
      lead_id: leadId,
      email_account_id: emailAccountId,
      ai_account_id: aiAccountId,
      sequence: i + 1,
      scheduled_at: scheduledAt.toISOString(),
      status: "scheduled",
    });
  }

  console.log(`[FOLLOWUPS] Scheduled ${intervals.length} follow-ups for lead ${leadId} (days ${intervals.join(', ')} from initial email)`);
}

// =============================================================================
// processFollowups — Pick up due follow-ups, generate via AI, and send
// =============================================================================

export async function processFollowups(): Promise<{
  processed: number;
  errors: string[];
}> {
  const sb = getSupabaseAdmin();
  const errors: string[] = [];
  let processed = 0;

  // Fetch due follow-ups (limit 25 per batch)
  const { data: dueFollowups } = await sb
    .from("followups")
    .select("*")
    .eq("status", "scheduled")
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(25);

  if (!dueFollowups || dueFollowups.length === 0) {
    return { processed: 0, errors: [] };
  }

  console.log(`[FOLLOWUPS] Processing ${dueFollowups.length} due follow-ups`);

  for (const followup of dueFollowups) {
    try {
      // Set status to processing
      await sb
        .from("followups")
        .update({ status: "processing", updated_at: new Date().toISOString() })
        .eq("id", followup.id);

      // 1. Fetch lead
      const { data: lead } = await sb
        .from("leads")
        .select("id, email, name, first_name, company, role, engagement_type")
        .eq("id", followup.lead_id)
        .single();

      if (!lead) {
        await sb
          .from("followups")
          .update({ 
            status: "failed", 
            failure_reason: "Lead not found",
            updated_at: new Date().toISOString() 
          })
          .eq("id", followup.id);
        errors.push(`Followup ${followup.id}: Lead not found`);
        continue;
      }

      // 2. Check for replies — skip follow-ups if lead replied
      const { data: replies } = await sb
        .from("replies")
        .select("id")
        .eq("lead_id", followup.lead_id)
        .limit(1);

      if (replies && replies.length > 0) {
        await sb
          .from("followups")
          .update({ 
            status: "skipped_replied", 
            failure_reason: "Lead replied",
            updated_at: new Date().toISOString() 
          })
          .eq("id", followup.id);
        console.log(`[FOLLOWUPS] Skipped follow-up for ${lead.email} — reply detected`);
        continue;
      }

      // 3. Check we haven't exceeded max follow-ups (sent count)
      const { count: sentCount } = await sb
        .from("followups")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", followup.campaign_id)
        .eq("lead_id", followup.lead_id)
        .eq("status", "sent");

      // 4. Fetch campaign for settings and custom prompt
      const { data: campaign } = await sb
        .from("campaigns")
        .select("id, custom_prompt, engagement_type, name")
        .eq("id", followup.campaign_id)
        .single();

      // 5. Fetch the original sent email for context
      const { data: sentEmails } = await sb
        .from("emails")
        .select("id, subject, body, thread_id, provider_message_id")
        .eq("campaign_id", followup.campaign_id)
        .eq("lead_id", followup.lead_id)
        .eq("status", "sent")
        .order("sent_at", { ascending: false })
        .limit(1);

      const sentEmail = sentEmails?.[0];

      // 6. Fetch email account for sender info
      const { data: emailAccount } = await sb
        .from("email_accounts")
        .select("id, email")
        .eq("id", followup.email_account_id)
        .single();

      // 7. Extract sender name from campaign assets or email account
      let senderName = emailAccount?.email?.split("@")[0] || "the sender";
      const { data: assets } = await sb
        .from("assets")
        .select("id, name, description")
        .eq("user_id", (await sb.from("campaigns").select("user_id").eq("id", followup.campaign_id).single()).data?.user_id)
        .limit(5);

      if (assets) {
        for (const asset of assets) {
          const match = (asset.name || "").match(/^([A-Z][a-z]+(?:\s[A-Z][a-z]+)+)\s*[-–—]\s*(Resume|CV|Profile)/i);
          if (match) {
            senderName = match[1];
            break;
          }
        }
      }

      // 8. Generate follow-up content via AI
      const { getAIProvider } = await import("../ai");
      const { getAiAccountById, getAccountAiConfig, getAiAccounts } = await import("../db");
      const { decryptData } = await import("../crypto/encryption");

      let aiProvider: any = null;
      let model = "gemini-1.5-flash";

      // Try AI account from followup record
      if (followup.ai_account_id) {
        const aiAccount = await getAiAccountById(followup.ai_account_id);
        if (aiAccount?.api_key_encrypted) {
          const apiKey = decryptData(aiAccount.api_key_encrypted);
          model = aiAccount.model || model;
          aiProvider = getAIProvider(apiKey, aiAccount.model);
        }
      }

      // Fallback: account AI config
      if (!aiProvider) {
        const config = await getAccountAiConfig(followup.email_account_id);
        if (config) {
          const aiAccount = await getAiAccountById(config.ai_account_id);
          if (aiAccount?.api_key_encrypted) {
            const apiKey = decryptData(aiAccount.api_key_encrypted);
            model = aiAccount.model || model;
            aiProvider = getAIProvider(apiKey, aiAccount.model);
          }
        }
      }

      // Fallback: user's first AI account
      if (!aiProvider) {
        const userId = (await sb.from("campaigns").select("user_id").eq("id", followup.campaign_id).single()).data?.user_id;
        if (userId) {
          const aiAccounts = await getAiAccounts(userId);
          if (aiAccounts.length > 0 && aiAccounts[0].api_key_encrypted) {
            const apiKey = decryptData(aiAccounts[0].api_key_encrypted);
            model = aiAccounts[0].model || model;
            aiProvider = getAIProvider(apiKey, aiAccounts[0].model);
          }
        }
      }

      // Fallback: env GEMINI_API_KEY
      if (!aiProvider && process.env.GEMINI_API_KEY?.trim()) {
        aiProvider = getAIProvider();
      }

      let subject: string;
      let body: string;
      let templateId: string | null = null;
      let assetId: string | null = null;

      // Build knowledge context for AI
      const knowledgeContext = assets?.map(a => a.description || "").filter(Boolean).join("\n") || "";

      if (aiProvider) {
        try {
          const customPrompt = campaign?.custom_prompt || "Write a polite, personalized B2B follow-up email";
          const firstName = lead.first_name || lead.name?.split(" ")[0] || "";
          const engagementType = followup.engagement_type || campaign?.engagement_type || "job";

          // Log knowledge context for debugging
          console.log(`[FOLLOWUPS] Knowledge context for ${lead.email}:`, {
            assetsCount: assets?.length || 0,
            hasDescriptions: assets?.some(a => a.description) || false,
            knowledgeContextLength: knowledgeContext.length,
          });

          const generated = await aiProvider.generateEmail({
            lead: {
              email: lead.email,
              name: lead.name,
              first_name: lead.first_name,
              last_name: (lead as any).last_name,
              company: lead.company,
              role: lead.role,
              job_url: (lead as any).job_url,
              location: (lead as any).location,
              source: (lead as any).source,
              linkedin_url: (lead as any).linkedin_url,
              company_url: (lead as any).company_url,
              notes: (lead as any).notes,
              metadata: (lead as any).metadata,
            },
            classification: {
              opportunity_type: engagementType === "freelance" ? "freelance" : "job",
              category: "other",
              confidence: 0.5,
              reason: "follow-up",
            },
            template: {
              subject: sentEmail?.subject || `Following up`,
              body: sentEmail?.body || `Hi ${firstName},`,
            },
            asset: knowledgeContext ? { name: "Knowledge Assets", content: knowledgeContext } : undefined,
            custom_prompt: customPrompt,
            engagement_type: engagementType,
            is_followup: true,
            original_subject: sentEmail?.subject,
            original_body: sentEmail?.body,
            followup_sequence: followup.sequence,
            sender_name: senderName,
          });

          subject = generated.subject || `Follow-up #${followup.sequence}: ${sentEmail?.subject || "Checking in"}`;
          body = generated.body || `Hi ${firstName},\n\nI'm following up on my previous email. I'd love to connect when you have a moment.\n\nBest regards,\n${senderName}`;
        } catch (aiErr: any) {
          console.error(`[FOLLOWUPS] AI generation failed for ${lead.email}, using fallback:`, aiErr.message);
          const firstName = lead.first_name || lead.name?.split(" ")[0] || "";
          subject = `Follow-up #${followup.sequence}: ${sentEmail?.subject || "Checking in"}`;
          body = `Hi ${firstName},\n\nI'm following up on my previous email regarding "${sentEmail?.subject || "our conversation"}". I understand you're busy, but I'd love to hear your thoughts when you have a moment.\n\nBest regards,\n${senderName}`;
        }
      } else {
        const firstName = lead.first_name || lead.name?.split(" ")[0] || "";
        subject = `Follow-up #${followup.sequence}: ${sentEmail?.subject || "Checking in"}`;
        body = `Hi ${firstName},\n\nI'm following up on my previous email regarding "${sentEmail?.subject || "our conversation"}". I understand you're busy, but I'd love to hear your thoughts when you have a moment.\n\nBest regards,\n${senderName}`;
      }

      // 9. Send the follow-up
      const result = await sendEmail({
        emailAccountId: followup.email_account_id,
        to: lead.email,
        subject,
        body,
        threadId: sentEmail?.thread_id || undefined,
      });

      if (result.success) {
        await sb
          .from("followups")
          .update({ 
            status: "sent", 
            sent_at: new Date().toISOString(), 
            subject,
            body,
            template_id: templateId,
            asset_id: assetId,
            updated_at: new Date().toISOString() 
          })
          .eq("id", followup.id);

        // Log the email
        await sb.from("emails").insert({
          campaign_id: followup.campaign_id,
          lead_id: followup.lead_id,
          email_account_id: followup.email_account_id,
          recipient_email: lead.email,
          recipient_name: lead.name || lead.email.split("@")[0],
          sequence_number: followup.sequence + 1,
          provider_message_id: result.messageId,
          thread_id: result.threadId,
          subject,
          body,
          status: "sent",
        });

        await logActivity({
          event_type: "followup_sent",
          entity_type: "followups",
          entity_id: followup.id,
          metadata: { lead_id: followup.lead_id, recipient_email: lead.email, sequence: followup.sequence },
        });

        processed++;
        console.log(`[FOLLOWUPS] Sent follow-up #${followup.sequence} to ${lead.email}`);
      } else {
        await sb
          .from("followups")
          .update({ 
            status: "failed", 
            failure_reason: result.error || "Email send failed",
            updated_at: new Date().toISOString() 
          })
          .eq("id", followup.id);
        errors.push(`Followup ${followup.id} to ${lead.email}: ${result.error}`);
      }
    } catch (err: any) {
      console.error(`[FOLLOWUPS] Error processing followup ${followup.id}:`, err.message);
      await sb
        .from("followups")
        .update({ 
          status: "failed", 
          failure_reason: err.message,
          updated_at: new Date().toISOString() 
        })
        .eq("id", followup.id);
      errors.push(`Followup ${followup.id}: ${err.message}`);
    }
  }

  return { processed, errors };
}
