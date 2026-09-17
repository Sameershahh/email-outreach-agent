import { getSupabaseAdmin } from "../db/supabase-admin";
import { logActivity } from "../db";
import { getAIProvider } from "../ai";
import { getOAuth2Client, ensureValidToken } from "../gmail";
import { google } from "googleapis";

export async function checkForReplies(): Promise<{
  checked: number;
  repliesFound: number;
}> {
  const sb = getSupabaseAdmin();
  let repliesFound = 0;

  const { data: accounts } = await sb
    .from("email_accounts")
    .select("*")
    .eq("status", "connected");

  if (!accounts) return { checked: 0, repliesFound: 0 };

  for (const account of accounts) {
    try {
      const accessToken = await ensureValidToken(account.oauth_credentials_encrypted, account.id);
      const oauth2Client = getOAuth2Client();
      oauth2Client.setCredentials({ access_token: accessToken });
      const gmail = google.gmail({ version: "v1", auth: oauth2Client });

      const { data: messages } = await gmail.users.messages.list({
        userId: "me",
        q: "is:unread newer_than:1d",
        maxResults: 20,
      });

      if (!messages.messages) continue;

      for (const msg of messages.messages) {
        if (!msg.id) continue;

        const { data: fullMsg } = await gmail.users.messages.get({
          userId: "me",
          id: msg.id,
          format: "full",
        });

        const headers = (fullMsg.payload?.headers || []) as { name: string; value: string }[];
        const fromHeader = headers.find((h) => h.name === "From");
        const subjectHeader = headers.find((h) => h.name === "Subject");
        const fromEmail = fromHeader?.value?.match(/<(.+)>/)?.[1] || fromHeader?.value || "";

        const { data: existingLead } = await sb
          .from("leads")
          .select("id")
          .ilike("email", fromEmail)
          .single();

        if (!existingLead) continue;

        const { data: existingReply } = await sb
          .from("replies")
          .select("id")
          .eq("lead_id", existingLead.id)
          .eq("provider_message_id", msg.id)
          .single();

        if (existingReply) continue;

        const body = fullMsg.snippet || "";
        let classification = "unknown";
        let confidence = 0;

        try {
          const aiProvider = getAIProvider();
          const result = await aiProvider.classifyReply({
            reply_content: body,
            original_subject: subjectHeader?.value || undefined,
          });
          classification = result.classification;
          confidence = result.confidence;
        } catch {
          // AI unavailable, keep defaults
        }

        await sb.from("replies").insert({
          lead_id: existingLead.id,
          provider_message_id: msg.id,
          thread_id: fullMsg.threadId,
          content: body,
          classification,
          confidence,
        });

        await sb
          .from("leads")
          .update({
            status: classification === "positive" || classification === "interested" ? "positive" : "replied",
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingLead.id);

        await sb
          .from("followups")
          .update({ status: "stopped", updated_at: new Date().toISOString() })
          .eq("lead_id", existingLead.id)
          .eq("status", "scheduled");

        await logActivity({
          event_type: "reply_received",
          entity_type: "replies",
          metadata: { lead_id: existingLead.id, classification },
        });

        repliesFound++;
      }
    } catch (error) {
      console.error(`Reply check failed for account ${account.email}:`, error);
    }
  }

  return { checked: accounts.length, repliesFound };
}
