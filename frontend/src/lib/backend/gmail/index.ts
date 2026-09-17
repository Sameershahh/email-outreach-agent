import { google } from "googleapis";

const SCOPES = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
];

// Lazy getter: reads process.env at call time, never at module import
export function getOAuth2Client() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth credentials missing. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.");
  }
  if (!redirectUri) {
    throw new Error("GOOGLE_REDIRECT_URI not set. Required for OAuth callback. Set to https://your-app.vercel.app/api/gmail/callback in production.");
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function getAuthUrl(forceConsent = true): string {
  const oauth2Client = getOAuth2Client();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: forceConsent ? "consent" : "none",
  });
}

export async function getTokensFromCode(code: string) {
  const oauth2Client = getOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  return tokens;
}

export async function getUserInfo(accessToken: string) {
  const oauth2Client = getOAuth2Client();
  oauth2Client.setCredentials({ access_token: accessToken });
  const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
  const { data } = await oauth2.userinfo.get();
  return data;
}

export async function refreshAccessToken(refreshToken: string): Promise<{
  access_token: string;
  expiry_date?: number;
} | null> {
  try {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({ refresh_token: refreshToken });
    const { credentials } = await oauth2Client.refreshAccessToken();
    return {
      access_token: credentials.access_token || "",
      expiry_date: credentials.expiry_date || undefined,
    };
  } catch {
    return null;
  }
}

export interface GmailMessage {
  id: string;
  threadId: string;
  snippet: string;
  payload?: {
    headers: { name: string; value: string }[];
  };
}

export interface GmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface GmailSendResult {
  messageId: string;
  threadId: string;
}

export class GmailSendError extends Error {
  public readonly code: string;
  public readonly status: number | undefined;
  public readonly reason: string | undefined;
  public readonly helpUrl: string | undefined;

  constructor(params: {
    message: string;
    code: string;
    status?: number;
    reason?: string;
    helpUrl?: string;
  }) {
    super(params.message);
    this.name = "GmailSendError";
    this.code = params.code;
    this.status = params.status;
    this.reason = params.reason;
    this.helpUrl = params.helpUrl;
  }
}

export async function sendGmailEmail(
  accessToken: string,
  options: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    attachments?: GmailAttachment[];
  }
): Promise<GmailSendResult> {
  const oauth2Client = getOAuth2Client();
  oauth2Client.setCredentials({ access_token: accessToken });
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });

  const boundary = `boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const hasAttachments = options.attachments && options.attachments.length > 0;

  const emailParts: string[] = [
    `From: me`,
    `To: ${options.to}`,
    `Subject: ${options.subject}`,
    "MIME-Version: 1.0",
  ];

  if (hasAttachments) {
    emailParts.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
    emailParts.push("");
    emailParts.push(`--${boundary}`);
    emailParts.push("Content-Type: text/plain; charset=utf-8");
    emailParts.push("Content-Transfer-Encoding: 7bit");
    emailParts.push("");
    emailParts.push(options.body);

    for (const att of options.attachments!) {
      emailParts.push(`--${boundary}`);
      emailParts.push(`Content-Type: ${att.contentType}; name="${att.filename}"`);
      emailParts.push(`Content-Disposition: attachment; filename="${att.filename}"`);
      emailParts.push("Content-Transfer-Encoding: base64");
      emailParts.push("");
      // Wrap base64 at 76 characters per RFC 2046 Section 5.1.1
      const rawBase64 = att.content.toString("base64");
      const wrapped = rawBase64.match(/.{1,76}/g)?.join("\r\n") || rawBase64;
      emailParts.push(wrapped);
    }

    emailParts.push(`--${boundary}--`);
  } else {
    emailParts.push("Content-Type: text/plain; charset=utf-8");
    emailParts.push("Content-Transfer-Encoding: 7bit");
    emailParts.push("");
    emailParts.push(options.body);
  }

  const rawEmail = emailParts.join("\r\n");
  const encodedEmail = Buffer.from(rawEmail)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  try {
    const { data } = await gmail.users.messages.send({
      userId: "me",
      requestBody: {
        raw: encodedEmail,
        threadId: options.threadId,
      },
    });

    return {
      messageId: data.id || "",
      threadId: data.threadId || data.id || "",
    };
  } catch (error: any) {
    const status = error?.response?.status as number | undefined;
    const reason = error?.errors?.[0]?.reason as string | undefined;
    const message = error?.message as string || "Gmail API request failed";

    if (status === 403 && reason === "accessNotConfigured") {
      throw new GmailSendError({
        message: "Gmail API is disabled in your Google Cloud Console. Enable it at: https://console.cloud.google.com/apis/library/gmail.googleapis.com",
        code: "GMAIL_API_NOT_ENABLED",
        status,
        reason,
        helpUrl: "https://console.cloud.google.com/apis/library/gmail.googleapis.com",
      });
    }

    if (status === 401 || reason === "invalidToken" || reason === "tokenExpired") {
      throw new GmailSendError({
        message: "Gmail access token is invalid or expired. Reconnect your Gmail account.",
        code: "GMAIL_TOKEN_INVALID",
        status,
        reason,
      });
    }

    if (status === 429) {
      throw new GmailSendError({
        message: "Gmail API rate limit exceeded. Try again later.",
        code: "GMAIL_RATE_LIMIT",
        status,
        reason,
      });
    }

    throw new GmailSendError({
      message: `Gmail API error: ${message}`,
      code: "GMAIL_SEND_FAILED",
      status,
      reason,
    });
  }
}

export async function listGmailMessages(
  accessToken: string,
  query: string,
  maxResults: number = 10
): Promise<GmailMessage[]> {
  try {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({ access_token: accessToken });
    const gmail = google.gmail({ version: "v1", auth: oauth2Client });

    const { data } = await gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults,
    });

    const messages = data.messages || [];
    const result: GmailMessage[] = [];

    for (const msg of messages) {
      if (!msg.id) continue;
      const { data: fullMsg } = await gmail.users.messages.get({
        userId: "me",
        id: msg.id,
        format: "metadata",
        metadataHeaders: ["From", "To", "Subject", "Date"],
      });
      result.push({
        id: fullMsg.id || "",
        threadId: fullMsg.threadId || "",
        snippet: fullMsg.snippet || "",
        payload: fullMsg.payload as GmailMessage["payload"],
      });
    }

    return result;
  } catch {
    return [];
  }
}

export async function testGmailConnection(accessToken: string): Promise<boolean> {
  try {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({ access_token: accessToken });
    const gmail = google.gmail({ version: "v1", auth: oauth2Client });
    await gmail.users.getProfile({ userId: "me" });
    return true;
  } catch {
    return false;
  }
}

export async function ensureValidToken(
  oauthCredentialsEncrypted: string,
  emailAccountId: string
): Promise<string> {
  const { decryptData, encryptData } = await import("../crypto/encryption");
  const { getSupabaseAdmin } = await import("../db/supabase-admin");

  let credentials: { access_token: string; refresh_token?: string; expiry_date?: number };
  try {
    credentials = JSON.parse(decryptData(oauthCredentialsEncrypted));
  } catch {
    throw new Error("Email account not connected or OAuth token expired. Please reconnect your Gmail account.");
  }

  if (!credentials.refresh_token) {
    throw new Error("Email account not connected or OAuth token expired. Please reconnect your Gmail account.");
  }

  const now = Date.now();
  const fiveMinutes = 5 * 60 * 1000;
  const isExpired = !credentials.expiry_date || credentials.expiry_date - fiveMinutes < now;

  if (isExpired) {
    const refreshed = await refreshAccessToken(credentials.refresh_token);
    if (!refreshed) {
      throw new Error("Email account not connected or OAuth token expired. Please reconnect your Gmail account.");
    }

    credentials.access_token = refreshed.access_token;
    credentials.expiry_date = refreshed.expiry_date || now + 3600 * 1000;

    try {
      const sb = getSupabaseAdmin();
      await sb
        .from("email_accounts")
        .update({ oauth_credentials_encrypted: encryptData(JSON.stringify(credentials)) })
        .eq("id", emailAccountId);
    } catch {
      // Best-effort persist; token is still valid for this request
    }
  }

  return credentials.access_token;
}

export async function downloadAsset(
  storagePath: string,
  filename: string,
  mimeType: string
): Promise<GmailAttachment | null> {
  if (!storagePath || storagePath.startsWith("local/")) {
    console.warn(`[ASSET BROKEN] storagePath="${storagePath}" is a local fallback — file was never uploaded to storage. Cannot download.`);
    return null;
  }
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.storage
      .from("email-assets")
      .download(storagePath);
    if (error || !data) {
      const errMsg = error?.message || "No data";
      if (errMsg.includes("Object not found") || errMsg.includes("not found") || errMsg.includes("404")) {
        console.warn(`[ATTACHMENT WARNING]: Asset file not found in bucket at path "${storagePath}" (filename: ${filename}). Skipping attachment.`);
      } else {
        console.error(`[ATTACHMENT DOWNLOAD FAILED]: ${errMsg} (path: ${storagePath}, filename: ${filename})`);
      }
      return null;
    }
    const buffer = Buffer.from(await data.arrayBuffer());
    return { filename, content: buffer, contentType: mimeType || "application/octet-stream" };
  } catch (err: any) {
    console.error(`[ATTACHMENT DOWNLOAD ERROR]: ${err.message || err} (path: ${storagePath}, filename: ${filename})`);
    return null;
  }
}
