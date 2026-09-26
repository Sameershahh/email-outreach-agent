# AI Agent Suite

**A personal AI workforce that runs your outreach for you — a 24/7 WhatsApp assistant and an automated email outreach agent, all managed from one dashboard.**

Own-built, cloud-deployed, and live. You keep full human control: every agent can hand work back to you the moment it's out of its depth.

---

## What is this? (plain English)

Instead of one tool for WhatsApp and another for email, this project gives you **AI agents that talk to people on your behalf**:

- **WhatsApp Agent** — answers inbound WhatsApp chats 24/7. It's powered by a visual conversation flow (Typebot), replies in real time with media support, and escalates to a human whenever it should. Every conversation streams to a live dashboard.
- **Email Outreach Agent** — sends personalized cold outreach and follow-ups from your connected Gmail accounts, at your daily limits, then detects and classifies replies so you only look at the ones that matter.

Both agents share the same dark, glass-style dashboard (stat cards, charts, real-time conversation views) and run on free-tier, serverless infrastructure — no server to babysit.

---

## Deployment

| Piece | Where it runs |
|---|---|
| Dashboard (frontend) | Vercel · [`email-outreach-agent-blush.vercel.app`](https://email-outreach-agent-blush.vercel.app) |
| API backend | Vercel · [`email-outreach-agent-backend.vercel.app`](https://email-outreach-agent-backend.vercel.app) |
| WhatsApp webhook relay | Cloudflare Worker (`whatsapp-webhook`) |
| Database & storage | Supabase PostgreSQL (RLS-protected) |

---

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS — recharts, sonner, framer-motion, lucide-react
- **Backend**: Express (TypeScript), JWT session auth, AES-256 encryption for stored credentials
- **Database**: Supabase PostgreSQL
- **WhatsApp Agent**: Meta WhatsApp Cloud API (WABA) · Typebot as the AI brain · Cloudflare Worker webhook relay
- **Email Agent**: Gmail API via Google OAuth 2.0 (multi-account)
- **AI**: Google Gemini (primary) with Groq fallback, provider-agnostic abstraction

---

## Agents

### WhatsApp Agent (Phase 1)

Answers inbound messages automatically, with a human handoff anywhere in the flow.

- **Typebot brains** — conversation logic is a visual, editable flow (drag-and-drop), not hardcoded code
- **Live chat** — real-time inbound/outbound messages, send + receive media (images, audio, documents, stickers)
- **Human handoff** — agent quietly steps aside when a human picks up, then resumes automatically after a quiet period
- **Media notifications** — email alert (via SMTP) when a customer sends media
- **Real-time dashboard** — conversation list, per-chat detail view, prompt/flow tab, callback URL management
- **Webhook** — Meta events (messages + message echoes) relayed by a Cloudflare Worker to the backend, signature-verified

### Email Outreach Agent

Full outreach pipeline with human approval before anything sends.

- **Leads** — CSV/XLSX import with validation + deduplication
- **Campaigns** — templates with placeholders, daily sending limits
- **AI personalization** — Gemini generates/drafts tailored emails; you approve first
- **Follow-ups** — automatic sequences (e.g. Day 4 / Day 9)
- **Reply detection** — AI-classified inbound replies; analytics on sent/replied/positive/conversion rates
- **Multi-account Gmail** — connect several authorized senders via OAuth 2.0

### Getting started (development)

Requires Node 18+ and a terminal.

1. Clone the repo and install workspace dependencies:

   ```bash
   npm install
   ```

2. Configure environment — two files (see `.env.example` for the full list of every variable):

   ```bash
   # backend/.env        → server-only credentials (Supabase, Gmail OAuth, AI keys, WhatsApp, SMTP)
   # frontend/.env.local → NEXT_PUBLIC_API_URL, NEXT_PUBLIC_APP_URL, CRON_SECRET, Supabase public keys
   ```

3. Create the database schema:

   ```bash
   node run-migration.js
   ```

4. Start both servers in parallel:

   ```bash
   npm run dev          # backend on :4000 + frontend on :3000
   ```

5. Open `http://localhost:3000/login` and sign in with `DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD`.

> Production checklist: this is a **private, single-user** dashboard. Change the admin credentials, `JWT_SECRET`, and `ENCRYPTION_KEY` from defaults, keep `SUPABASE_SERVICE_ROLE_KEY` server-only, and never commit real `.env` values.

---

## Architecture

```
                    ┌──────────────────────────────────────────────┐
   WhatsApp user ──►│ Cloudflare Worker (webhook relay)            │
                    └──────────────────────┬───────────────────────┘
                                           ▼
┌──────────────────────┐    HTTPS    ┌─────────────────────────────────────┐
│  frontend/ (Next.js) │◄───────────►│  backend/ (Express, server-only)     │
│  Dashboard  ·  Auth  │             │  agents · gmail · whatsapp · queue   │
└──────────────────────┘             │  ai (Gemini/Groq) · replies · db     │
                                     └──────────────┬──────────────────────┘
                              Typebot ◄─────────────┤   ┌──────────────────┐
                              (AI brain)            └──►│ Supabase Postgres│
                                                       └──────────────────┘
```

```
Agents/
├── frontend/          Next.js App Router dashboard (auth, dashboard, agents)
├── backend/           Express API — agents, AI, Gmail, WhatsApp, queue, db
│   ├── whatsapp/      Meta Cloud API + Typebot integration, human handoff
│   ├── agents/        Email & follow-up agent logic
│   ├── gmail/         OAuth 2.0 + Gmail API
│   ├── ai/            Provider abstraction (Gemini + Groq fallback)
│   ├── queue/         DB-backed sending queue
│   └── routes/        REST endpoints
├── workers/           Cloudflare Worker (WhatsApp webhook → backend)
├── database/migrations  SQL schema (enums, tables, indexes, RLS)
├── shared/            Shared types & constants
└── scripts/           Utility scripts
```

---

## Repository notes

- `run-migration.js` applies `database/migrations/*` in order (enums → tables → indexes → RLS → `015_whatsapp`, `016_whatsapp_prompt`, `017_whatsapp_coexistence`).
- `DECISIONS.md` — architecture decisions; `PRODUCTION_READINESS_REPORT.md` — deployment/readiness audit.
- Worker `whatsapp-webhook` forwards Meta webhook events to the backend and requires matching `CRON`/webhook secrets.

## License

Private — internal use only.