# DECISIONS.md - Architecture & Implementation Decisions

## Decision 1: JWT login instead of Supabase Auth
V1 uses a single environment-configured dashboard username/password.
No public authentication system. Credentials via `.env` only.

## Decision 2: Gmail API instead of Gmail SMTP password
Google OAuth is the primary Gmail integration. No SMTP password storage.

## Decision 3: Multiple accounts are legitimate sending identities
Multiple Gmail accounts supported for operational separation.
Must not be used to bypass provider limits.

## Decision 4: Queue instead of synchronous bulk sending
All outreach is persisted in `email_queue` before sending.
No synchronous batch sends in HTTP requests.

## Decision 5: Human approval before AI-generated initial sends
V1 safety layer. All AI-generated emails require approval before entering the queue.

## Decision 6: Rules before AI
Deterministic matching rules used whenever possible to reduce cost, latency, and AI errors.
AI used as fallback when rules cannot classify.

## Decision 7: Provider abstraction
Email providers (`EmailProvider`) and AI providers (`AIProvider`) are abstracted via interfaces.
Gemini is the initial AI provider; Gmail is the initial email provider.

## Decision 8: Cloud-first
Product designed for Vercel + Supabase deployment. No self-hosted server required.

## Decision 9: Repository architecture
- `frontend/` - Next.js App Router + API route handlers (thin HTTP boundary)
- `backend/` - Server-only business logic, domain services, agents
- `database/` - PostgreSQL migrations, seed data
- `shared/` - Types, schemas, constants safe for both frontend and backend

## Decision 10: Encryption key
AES-256-GCM used for encrypting OAuth tokens and API keys stored in the database.
Key derived from `ENCRYPTION_KEY` or `JWT_SECRET` env var.

## Decision 11: Rate limiting
In-memory sliding window rate limiter for auth endpoints.
No Redis dependency in V1.

## Decision 12: Cron processing
Queue processing, follow-ups, and reply detection handled via the obfuscated endpoint `/api/v1/run-agent-77a2`.
Compatible with Vercel cron or external triggers. Responses return a generic status only; no lead data or internal state is exposed.
