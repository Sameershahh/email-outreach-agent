// WhatsApp Bot Phase 1 - Cloudflare Worker (free plan, reuse your ONE existing
// "whatsapp-webhook" worker).
//
// HOW TO USE (2 min):
//   1. Cloudflare Dashboard > Workers & Pages > your "whatsapp-webhook" worker > Edit code
//   2. Replace ALL the code with the contents of this file > Save and Deploy
//   3. Worker > Settings > Variables: add BACKEND_URL = <your backend base URL>
//      (NO trailing slash). It is called as BACKEND_URL/api/whatsapp/webhook.
//      Example: https://my-backend.vercel.app
//
// WHY THIS IS SAFE ON THE FREE PLAN:
//   - This worker is a THIN, zero-logic reverse proxy. It knows NO secrets.
//     All secrets (WHATSAPP_APP_SECRET, access token, Typebot token) live ONLY
//     in your backend, which is the only place that checks the signature.
//   - Only ONE worker variable is required (BACKEND_URL).
//
// WHY WE FORWARD RAW BYTES:
//   Meta signs the EXACT body it sends with X-Hub-Signature-256. If this worker
//   re-parses or re-formats the JSON (JSON.stringify, new Request(body=JSON),
//   etc.) the signature breaks -> backend returns 403 and nothing is saved.
//   So we forward the original bytes + that header untouched.
//
// FLOW:
//   Meta GET  (verify handshake) -> forward to backend -> backend checks
//   verify_token and returns hub.challenge (or 403) -> we return it unchanged.
//   Meta POST (inbound msg)      -> forward raw body + signature to backend ->
//   backend saves + calls Typebot + replies via Meta -> we pass through its
//   status (200 = delivered, so Meta retries only on 5xx).
//   Any other GET (browser check OR the Typebot flow's prompt Webhook node
//   that reads the bot prompt) -> proxy to backend /api/whatsapp/prompt so
//   the flow always receives { data: { system_prompt } }.
//
// FREE-PLAN NOTES:
//   - A browser GET (no hub.challenge) gets a small JSON, not a scary 403.
//   - No Cloudflare secrets to rotate; if you change the Meta App Secret, only
//     the backend env needs updating.
//   - Workers free tier: 100k requests/day, 30s wall-clock/request. Backend
//     replies within a few seconds for a single message, well under that.
// =============================================================================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const backendBase = (env.BACKEND_URL || "").replace(/\/+$/, "");

    if (!backendBase) {
      return json(500, { ok: false, error: "BACKEND_URL is not set on this Worker" });
    }

    const backend = backendBase + "/api/whatsapp/webhook";
    const promptBackend = backendBase + "/api/whatsapp/prompt";

    if (request.method === "GET") {
      // Meta verification handshake arrives as:
      //   GET /?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
      // Only forward when a challenge is present; the backend validates the
      // verify_token and echoes hub.challenge (or rejects with 403).
      if (url.searchParams.get("hub.challenge")) {
        const forwarded = await fetch(backend + url.search, {
          headers: { accept: "text/plain", "bypass-tunnel-reminder": "1" },
        });
        return new Response(await forwarded.text(), {
          status: forwarded.status,
          headers: { "content-type": "text/plain" },
        });
      }

      // Plain browser visit / health check / Typebot prompt webhook node.
      // The flow calls this worker (root path) inside a Webhook block with
      // response bodyPath "data.system_prompt" -> proxy to the backend's
      // GET /api/whatsapp/prompt which returns { data: { system_prompt } }.
      const forwarded = await fetch(promptBackend, {
        headers: { "bypass-tunnel-reminder": "1" },
      });
      return new Response(await forwarded.text(), {
        status: forwarded.status,
        headers: { "content-type": forwarded.headers.get("content-type") || "application/json" },
      });
    }

    if (request.method === "POST") {
      // Forward the raw body bytes + signature header WITHOUT touching either.
      const rawBody = await request.arrayBuffer();
      const headers = new Headers();
      headers.set("content-type", request.headers.get("content-type") || "application/json");
      headers.set("bypass-tunnel-reminder", "1");
      const signature = request.headers.get("x-hub-signature-256");
      if (signature) headers.set("x-hub-signature-256", signature);

      const forwarded = await fetch(backend, {
        method: "POST",
        headers,
        body: rawBody,
      });

      return new Response(await forwarded.text(), {
        status: forwarded.status,
        headers: { "content-type": forwarded.headers.get("content-type") || "text/plain" },
      });
    }

    return json(405, { ok: false, error: `${request.method} not supported` });
  },
};

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}