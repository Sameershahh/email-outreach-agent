import { getSupabaseAdmin } from "../db/supabase-admin";
import { decryptData } from "../crypto/encryption";
import { getOAuth2Client, sendGmailEmail, refreshAccessToken, ensureValidToken, GmailSendError, type GmailAttachment, type GmailSendResult } from "../gmail";
import { google } from "googleapis";

export interface SendEmailResult {
  success: boolean;
  messageId?: string;
  threadId?: string;
  error?: string;
  errorCode?: string;
  errorHelpUrl?: string;
}

export async function sendEmail(params: {
  emailAccountId: string;
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  attachments?: GmailAttachment[];
}): Promise<SendEmailResult> {
  const sb = getSupabaseAdmin();

  const { data: account, error: accError } = await sb
    .from("email_accounts")
    .select("*")
    .eq("id", params.emailAccountId)
    .single();

  if (accError || !account) {
    return { success: false, error: "Email account not found", errorCode: "ACCOUNT_NOT_FOUND" };
  }

  if (account.status !== "connected") {
    return { success: false, error: `Account is ${account.status}`, errorCode: "ACCOUNT_DISCONNECTED" };
  }

  // Check daily limit using actual sent emails today (not stale counter)
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const { count: sentToday } = await sb
    .from("emails")
    .select("id", { count: "exact", head: true })
    .eq("email_account_id", params.emailAccountId)
    .eq("status", "sent")
    .gte("sent_at", todayStart.toISOString());

  const dailyLimit = account.daily_limit || 50;
  if ((sentToday || 0) >= dailyLimit) {
    return { success: false, error: `Daily limit reached (${sentToday}/${dailyLimit})`, errorCode: "DAILY_LIMIT" };
  }

  let accessToken: string;
  try {
    accessToken = await ensureValidToken(account.oauth_credentials_encrypted, account.id);
  } catch (err: any) {
    await sb
      .from("email_accounts")
      .update({ status: "error", updated_at: new Date().toISOString() })
      .eq("id", params.emailAccountId);
    return { success: false, error: err.message || "OAuth token invalid", errorCode: "TOKEN_REFRESH_FAILED" };
  }

  try {
    const result: GmailSendResult = await sendGmailEmail(accessToken, {
      to: params.to,
      subject: params.subject,
      body: params.body,
      threadId: params.threadId,
      attachments: params.attachments,
    });

    await sb
      .from("email_accounts")
      .update({
        sent_today: account.sent_today + 1,
        last_sent_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", params.emailAccountId);

    return {
      success: true,
      messageId: result.messageId,
      threadId: result.threadId,
    };
  } catch (error) {
    if (error instanceof GmailSendError) {
      return {
        success: false,
        error: error.message,
        errorCode: error.code,
        errorHelpUrl: error.helpUrl,
      };
    }
    const msg = error instanceof Error ? error.message : "Unknown send error";
    return { success: false, error: msg, errorCode: "UNKNOWN_ERROR" };
  }
}
