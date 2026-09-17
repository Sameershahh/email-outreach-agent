# AI Email Outreach Agent

Production-oriented, cloud-deployable AI email outreach platform with multiple authorized Gmail sending accounts, campaign/lead management, AI-assisted email personalization, scheduled outreach, follow-ups, analytics, and a professional dark navy dashboard.

## Architecture

```
frontend/    → Next.js App Router dashboard + API route boundary
backend/     → Server-only business logic, services, agents
database/    → PostgreSQL migrations and schema
shared/      → Shared types, schemas, constants
```

## Tech Stack

- **Frontend**: Next.js 14, TypeScript, Tailwind CSS, Lucide icons
- **Backend**: Next.js Route Handlers, Server Actions, TypeScript
- **Database**: Supabase PostgreSQL
- **Email**: Gmail API via Google OAuth 2.0
- **AI**: Google Gemini (provider-agnostic abstraction)
- **Auth**: JWT (jose) with HttpOnly cookies

## Getting Started

1. Clone the repository
2. Copy `.env.example` to `.env.local`
3. Fill in your environment variables
4. Run `npm install`
5. Run `npm run dev`
6. Open `http://localhost:3000/login`

## Environment Variables

See `.env.example` for all required variables:

- `DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD` - Dashboard login credentials
- `JWT_SECRET` - JWT signing secret
- `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` - Supabase connection
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` - Google OAuth
- `GEMINI_API_KEY` - Gemini AI API key

## Database Setup

1. Create a Supabase project
2. Run the migration files in `database/migrations/` in order:
   - `001_create_enums.sql`
   - `002_create_tables.sql`
   - `003_create_indexes.sql`
   - `004_rls_policies.sql`

## Key Features

- **Lead Management**: CSV/XLSX import with validation and deduplication
- **Campaign Management**: Create campaigns, assign leads, set daily limits
- **Template Engine**: Reusable email templates with `{{variable}}` placeholders
- **AI Email Generation**: Gemini-powered personalized email creation
- **Approval Queue**: Human review before sending
- **Gmail OAuth**: Multi-account support with secure token handling
- **Persistent Queue**: Database-backed email sending queue
- **Follow-up Sequences**: Automatic follow-ups (Day 4, Day 9)
- **Reply Detection**: AI-classified reply processing
- **Analytics**: Real-time campaign and account performance metrics

## Project Structure

```
Agents/
├── frontend/          Next.js application
│   └── src/
│       ├── app/       Routes (auth, dashboard, api)
│       ├── components UI components
│       └── lib/       Client + server utilities
├── backend/           Server-only modules
│   ├── agents/        Email & follow-up agents
│   ├── ai/            AI provider abstraction
│   ├── gmail/         Gmail OAuth & API
│   ├── db/            Database access layer
│   ├── queue/         Queue processor & sender
│   └── ...
├── database/          Migrations & schema
├── shared/            Shared types & schemas
└── docs/              Documentation
```

## Deployment

- **Frontend**: Vercel (auto-detected monorepo)
- **Database**: Supabase
- **No self-hosted server required**

## License

Private - Internal use only
