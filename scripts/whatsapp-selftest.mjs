// WhatsApp Bot — local self-test (Phase 1).
// Spins nothing up itself: it EXPECTS the backend already running (node server.ts / npx tsx server.ts).
//
// Usage:  node scripts/whatsapp-selftest.mjs
//
// Reads real config from backend/.env. Runs these checks:
//   1. GET  /api/health
//   2. GET  /api/whatsapp/webhook  correct verify_token  -> 200 + challenge echo
//   3. GET  /api/whatsapp/webhook  wrong verify_token    -> 403
//   4. POST /api/whatsapp/webhook  wrong signature       -> 403
//   5. POST /api/whatsapp/webhook  valid signed payload  -> 200 + message persisted in Supabase
//   6. POST duplicate message id                         -> ignored (idempotent)
//   7. POST non-text (image) message                     -> persisted, no Typebot
//   8. Typebot probes (both routes) reported, not blocking
//   9. Graph API token/phone probe (read-only)
// Cleanup: deletes the test conversation (cascades its messages) so no junk remains.

import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BACKEND_DIR = join(ROOT, "backend");
const ENV_PATH = join(BACKEND_DIR, ".env");

const results = [];
let failed = 0;

function check(name, ok, detail = "") {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) failed++;
  const icon = ok ? "PASS" : "FAIL";
  console.log(`  [${icon}] ${name}${detail ? ` — ${detail}` : ""}`);
}

function parseEnvFile(path) {
  const env = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[m[1]] = val;
  }
  return env;
}

const env = parseEnvFile(ENV_PATH);
const PORT = env.BACKEND_PORT || "4000";
const BASE = `http://localhost:${PORT}/api/whatsapp`;

const appSecret = env.WHATSAPP_APP_SECRET;
const verifyToken = env.WHATSAPP_VERIFY_TOKEN;
const waId = "+15559990000";

function sign(raw) {
  return `sha256=${createHmac("sha256", appSecret).update(raw).digest("hex")}`;
}

function textPayload({ body, id, type = "text", name = "Test Customer" }) {
  return Buffer.from(
    JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          id: env.WHATSAPP_BUSINESS_ACCOUNT_ID || "984120874678140",
          changes: [
            {
              value: {
                messaging_product: "whatsapp",
                metadata: {
                  display_phone_number: `${env.WHATSAPP_PHONE_NUMBER_ID || "0"}`,
                  phone_number_id: env.WHATSAPP_PHONE_NUMBER_ID || "1211647332031490",
                },
                contacts: [{ profile: { name }, wa_id: waId }],
                messages: [
                  {
                    from: waId,
                    id: id,
                    timestamp: Math.floor(Date.now() / 1000).toString(),
                    type,
                    text: type === "text" ? { body } : undefined,
                    image: type === "image" ? { id: "SELFTEST_IMG", mime_type: "image/jpeg" } : undefined,
                  },
                ],
              },
              field: "messages",
            },
          ],
        },
      ],
    })
  );
}

async function postWebhook(raw) {
  const res = await fetch(`${BASE}/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": sign(raw) },
    body: raw,
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}

async function rest(tail) {
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${tail}`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });
  return res.json();
}

console.log(`\nBackend under test: ${BASE}`);
console.log(`Supabase: ${env.NEXT_PUBLIC_SUPABASE_URL}\n`);

// 1. Health
try {
  const res = await fetch(`http://localhost:${PORT}/api/health`);
  const health = await res.json();
  check("Health check returns ok", res.status === 200 && health.status === "ok", `status=${res.status}`);
} catch (e) {
  check("Health check returns ok", false, e.message);
}

// 2. Handshake, correct token
{
  const res = await fetch(
    `${BASE}/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(verifyToken)}&hub.challenge=CHALLENGE_ABC123`,
    { headers: { accept: "text/plain" } }
  );
  const text = await res.text();
  check("Handshake GET (correct token) echoes challenge", res.status === 200 && text === "CHALLENGE_ABC123", `status=${res.status}, body=${text}`);
}

// 3. Handshake, wrong token
{
  const res = await fetch(
    `${BASE}/webhook?hub.mode=subscribe&hub.verify_token=WRONG&hub.challenge=CHALLENGE_ABC123`
  );
  check("Handshake GET (wrong token) rejected", res.status === 403, `status=${res.status}`);
}

// 4. Bad signature rejected
{
  const raw = textPayload({ body: "hi", id: "wamid.SELFTEST.BAD" });
  const res = await fetch(`${BASE}/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=0000" },
    body: raw,
  });
  check("Webhook POST with bad signature rejected", res.status === 403, `status=${res.status}`);
}

// 5. Valid signed text message persisted
const idA = "wamid.SELFTEST.A";
{
  const raw = textPayload({ body: "Hello there, selftest", id: idA });
  const { status, json } = await postWebhook(raw);
  check("Webhook POST valid signed text returns 200", status === 200, `status=${status}`);
  check("Webhook reports persisted message id", json?.messageId?.length > 0, `messageId=${json?.messageId}`);
  const convs = await rest(`whatsapp_conversations?select=*&wa_id=eq.${encodeURIComponent(waId)}`);
  const msgs = await rest(`whatsapp_messages?select=*&provider_message_id=eq.${idA}`);
  check("Conversation row created", Array.isArray(convs) && convs.length === 1, `conv=${convs.length}`);
  check("Message row persisted inbound", Array.isArray(msgs) && msgs.length === 1 && msgs[0].direction === "inbound", `msgs=${msgs.length}`);
}

// 6. Duplicate idempotency
{
  const raw = textPayload({ body: "Hello there, selftest", id: idA });
  const { status, json } = await postWebhook(raw);
  const msgs = await rest(`whatsapp_messages?select=id&provider_message_id=eq.${idA}`);
  check("Duplicate message id rejected (idempotent)", status === 200 && json?.duplicate === true && msgs.length === 1, `duplicatesAllowed=${msgs.length}`);
}

// 7. Non-text message persisted, no Typebot
const idB = "wamid.SELFTEST.IMG";
{
  const raw = textPayload({ body: "", id: idB, type: "image" });
  const { status, json } = await postWebhook(raw);
  const msgs = await rest(`whatsapp_messages?select=*&provider_message_id=eq.${idB}`);
  check("Image message persisted", status === 200 && msgs.length === 1, `status=${status}, imageMsgs=${msgs.length}`);
  check("No AI reply attempted for image", json?.repliesSent === 0, `repliesSent=${json?.repliesSent}`);
}

// 8. Typebot probes (informational)
{
  const tbUrl = (env.TYPEBOT_API_URL || "").replace(/\/+$/, "");
  const tbId = env.TYPEBOT_TYPEBOT_ID || "";
  const token = env.TYPEBOT_API_TOKEN || env.TYPEBOT_API_KEY || "";
  if (tbUrl && tbId) {
    const probe = async (path, withAuth) => {
      try {
        const res = await fetch(`${tbUrl}/api/v1/typebots/${tbId}${path}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(withAuth && token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ isOnlyRegistering: false, textBubbleContentFormat: "markdown", prefilledVariables: {} }),
        });
        return `HTTP ${res.status}`;
      } catch (e) {
        return e.message;
      }
    };
    const pub = await probe("/startChat", false);
    const prev = await probe("/preview/startChat", true);
    // Backend uses the PUBLIC route only when no token exists; otherwise it uses
    // the PREVIEW route. A 404 on the public route is normal for an unpublished
    // flow, so only the route the backend actually uses must respond.
    const usable = token
      ? prev.startsWith("HTTP 2")
      : pub.startsWith("HTTP 2");
    check("Typebot reachable via the route backend uses", usable, `preview(token)=${prev} | public=${pub}${token ? "" : " (no token set)"}`);
  } else {
    check("Typebot probes skipped", false, "TYPEBOT_API_URL/TYPEBOT_TYPEBOT_ID not set");
  }
}

// 9. Graph API phone probe (read-only, confirms token validity)
{
  try {
    const phoneId = env.WHATSAPP_PHONE_NUMBER_ID;
    const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}?fields=display_phone_number,quality_rating,verified_name`, {
      headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` },
    });
    if (res.status === 200) {
      const d = await res.json();
      check("Graph API token valid + phone reachable", Boolean(d.display_phone_number), `${d.display_phone_number} (${d.quality_rating})`);
    } else {
      check("Graph API token valid + phone reachable", false, `HTTP ${res.status}`);
    }
  } catch (e) {
    check("Graph API token valid + phone reachable", false, e.message);
  }
}

// Cleanup: delete the test conversation (cascades its messages)
{
  const res = await fetch(
    `${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/whatsapp_conversations?wa_id=eq.${encodeURIComponent(waId)}`,
    { method: "DELETE", headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, Prefer: "return=representation" } }
  );
  const rows = await res.json().catch(() => null);
  const left = await rest(`whatsapp_messages?select=id&provider_message_id=in.(${[idA, idB].join(",")})`);
  check("Cleanup: test rows removed", (Array.isArray(rows) && rows.length >= 1) && (!Array.isArray(left) || left.length === 0), `remaining=${Array.isArray(left) ? left.length : "?"}`);
}

console.log(`\n\nRESULT: ${failed === 0 ? "ALL PASS" : `${failed} FAILED`}`);
if (failed > 0) {
  for (const r of results.filter((r) => !r.ok)) console.log(`  FAILED: ${r.name} — ${r.detail}`);
}
process.exit(failed === 0 ? 0 : 1);