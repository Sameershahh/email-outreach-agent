import { getSupabaseAdmin } from "../db/supabase-admin";
import { sendEmail } from "./sender";
import { logActivity } from "../db";
import type { GmailAttachment } from "../gmail";

export async function processQueue(): Promise<{
  processed: number;
  failed: number;
  errors: string[];
}> {
  const sb = getSupabaseAdmin();
  const errors: string[] = [];
  let processed = 0;
  let failed = 0;

  const { data: dueItems } = await sb
    .from("email_queue")
    .select("*")
    .in("status", ["approved", "scheduled"])
    .lte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(10);

  if (!dueItems || dueItems.length === 0) {
    return { processed: 0, failed: 0, errors: [] };
  }

  for (const item of dueItems) {
    const { error: claimError } = await sb
      .from("email_queue")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", item.id)
      .in("status", ["approved", "scheduled"]);

    if (claimError) continue;

    const { data: lead } = await sb
      .from("leads")
      .select("email")
      .eq("id", item.lead_id)
      .single();

    if (!lead) {
      await sb
        .from("email_queue")
        .update({ status: "failed", last_error: "Lead not found", updated_at: new Date().toISOString() })
        .eq("id", item.id);
      failed++;
      continue;
    }

    // Fetch campaign attachments if available
    let attachments: GmailAttachment[] | undefined;
    if (item.campaign_id) {
      const { data: campaign } = await sb
        .from("campaigns")
        .select("attached_asset_ids")
        .eq("id", item.campaign_id)
        .single();

      const assetIds = campaign?.attached_asset_ids;
      if (assetIds && Array.isArray(assetIds) && assetIds.length > 0) {
        const { data: assets } = await sb
          .from("assets")
          .select("id, name, storage_path, mime_type, original_filename")
          .in("id", assetIds)
          .eq("type", "attachment");

        if (assets && assets.length > 0) {
          attachments = [];
          for (const asset of assets) {
            try {
              const { data: fileData, error: dlError } = await sb.storage
                .from("email-assets")
                .download(asset.storage_path);

              if (!dlError && fileData) {
                const buffer = Buffer.from(await fileData.arrayBuffer());
                attachments.push({
                  filename: asset.original_filename || asset.name,
                  content: buffer,
                  contentType: asset.mime_type || "application/octet-stream",
                });
              }
            } catch (attErr) {
              console.error(`Failed to download attachment ${asset.id}:`, attErr);
            }
          }
          if (attachments.length === 0) attachments = undefined;
        }
      }
    }

    const result = await sendEmail({
      emailAccountId: item.email_account_id,
      to: lead.email,
      subject: item.subject,
      body: item.body,
      threadId: item.thread_id || undefined,
      attachments,
    });

    if (result.success) {
      await sb
        .from("email_queue")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          provider_message_id: result.messageId,
          thread_id: result.threadId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      await sb.from("emails").insert({
        campaign_id: item.campaign_id,
        lead_id: item.lead_id,
        email_account_id: item.email_account_id,
        sequence_number: item.sequence_number,
        provider_message_id: result.messageId,
        thread_id: result.threadId,
        subject: item.subject,
        body: item.body,
        status: "sent",
      });

      await logActivity({
        event_type: "email_sent",
        entity_type: "email_queue",
        entity_id: item.id,
        metadata: { provider_message_id: result.messageId },
      });

      processed++;
    } else {
      const attemptCount = (item.attempt_count || 0) + 1;
      await sb
        .from("email_queue")
        .update({
          status: attemptCount >= 3 ? "failed" : "scheduled",
          last_error: result.error,
          attempt_count: attemptCount,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      errors.push(`Queue ${item.id}: ${result.error}`);
      failed++;
    }
  }

  return { processed, failed, errors };
}
