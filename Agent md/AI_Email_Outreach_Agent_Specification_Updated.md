**\# AI Email Outreach Agent**

**\## Product Requirements, Architecture & Implementation
Specification**

**\*\*Document purpose:\*\*** This is the source-of-truth specification
for a

CLI coding agent to build the application from scratch.

**\*\*Primary goal:\*\*** Build a production-oriented, cloud-deployable
AI email

outreach platform that supports multiple authorized Gmail sending

accounts, campaign/lead management, AI-assisted email classification and

personalization, scheduled outreach, follow-ups, analytics, and a

professional dark navy/white dashboard.

**\*\*Important implementation rule:\*\*** Do not invent features,
credentials,

providers, database fields, workflows, or business rules that are not

defined in this document unless they are required to make an explicitly

defined feature work. If an implementation detail is ambiguous, choose

the simplest production-safe option and document the decision in code

comments or \`DECISIONS.md\`.

**------------------------------------------------------------------------**

**\# 1. Product Vision**

The application is a personal, scalable email outreach operating system.

For the first version, the user should be able to:

1\.  Log into a private dashboard using one username and password

    supplied through environment variables.

2\.  Connect multiple authorized Gmail accounts through Google OAuth.

3\.  Connect/configure AI accounts, initially Gemini-compatible API
keys.

4\.  Upload leads from CSV/XLSX files.

5\.  Store and manage leads in the database.

6\.  Create campaigns.

7\.  Define reusable email templates.

8\.  Upload/manage resumes and other outreach assets.

9\.  Automatically classify each lead/opportunity.

10\. Automatically choose the most appropriate template and asset.

11\. Generate personalized emails using AI.

12\. Review generated emails before sending.

13\. Approve emails and place them into a sending queue.

14\. Send through the selected Gmail account.

15\. Schedule outreach while respecting configured account/campaign

    limits.

16\. Track lead status and email activity.

17\. Automatically process replies.

18\. Stop follow-ups when a lead replies.

19\. Run follow-up sequences.

20\. View analytics and campaign/account performance.

21\. Operate in the cloud without the user's PC needing to remain on.

The initial practical scale target is:

\> \*\*2--3 Gmail accounts and approximately 50--100 legitimate outreach

\> emails per day in total\*\*, subject to Gmail/provider limits,
account

\> reputation, applicable policies, and configured limits.

The system must NOT use multiple accounts to evade provider limits, spam

controls, or platform restrictions.

**------------------------------------------------------------------------**

**\# 2. Core Architecture**

\`\`\` text

                         YOUR DASHBOARD

                              \|

              +---------------+---------------+

              \|                               \|

        Gmail Accounts                    Campaigns

              \|                               \|

      +-------+-------+                       \|

      \|       \|       \|                       \|

    Gmail A Gmail B Gmail C              Lead Database

      \|       \|       \|                       \|

    OAuth   OAuth   OAuth                     \|

      \|       \|       \|                       \|

    Gmail   Gmail   Gmail                     \|

     API     API     API                      \|

      \|       \|       \|                       \|

    AI-A    AI-B    AI-C                      \|

      \|       \|       \|                       \|

      +-------+-------+-----------------------+

                      \|

                Outreach Engine

                      \|

                Queue / Scheduler

                      \|

                   Analytics

\`\`\`

This diagram represents the logical relationship, not a requirement that

Gmail A must permanently use AI A.

**\## 2.1 Account relationship**

Email accounts and AI accounts are separate entities.

Example:

\`\`\` text

Gmail Account A -\> default AI Account A

Gmail Account B -\> default AI Account B

Gmail Account C -\> default AI Account C

\`\`\`

The application must also allow an explicit AI-account override for a

campaign/job if needed.

Every outreach job and every queued email must record the exact

\`email_account_id\` and \`ai_account_id\` used.

This prevents accidental cross-account sending or generation.

**------------------------------------------------------------------------**

**\# 3. Technology Stack**

Use the following stack unless there is a compelling technical reason

documented in \`DECISIONS.md\`.

**\## Frontend**

\-   Next.js

\-   TypeScript

\-   App Router

\-   Tailwind CSS

\-   shadcn/ui

\-   Lucide icons

\-   Responsive dashboard UI

**\## Backend/API**

Prefer a Next.js server-side architecture using:

\-   Next.js Route Handlers

\-   Server Actions where appropriate

\-   TypeScript

\-   Server-only service modules

Do not expose provider secrets to the browser.

**\## Database**

\-   Supabase PostgreSQL

**\## File storage**

\-   Supabase Storage

Use Storage for:

\-   resumes

\-   CVs

\-   PDFs

\-   outreach attachments

\-   imported source files where retention is required

Do not store large files directly inside PostgreSQL.

**\## Email**

Primary:

\-   Gmail API

\-   Google OAuth 2.0

Do not ask the user to store Gmail passwords.

If SMTP support is added later, implement it through a provider

abstraction rather than coupling the application to SMTP.

**\## AI**

Initial provider:

\-   Gemini-compatible API

The AI layer must be provider-agnostic so another provider can be added

later.

**\## Deployment**

Target:

\-   Vercel for the web application

\-   Supabase for database/storage/backend-adjacent services

No self-hosted server is required for the intended deployment.

**------------------------------------------------------------------------**

**\# 4. Non-Goals**

Do NOT implement these in V1 unless explicitly requested later:

\-   LinkedIn automation

\-   LinkedIn scraping

\-   WhatsApp automation

\-   SMS automation

\-   browser automation for Gmail

\-   storing Gmail passwords

\-   CAPTCHA solving

\-   proxy rotation

\-   spam-control bypassing

\-   account rotation designed to bypass provider limits

\-   automatic bulk scraping of random websites

\-   automatic sending without configurable safeguards

\-   public user registration

\-   complex RBAC

\-   subscription/billing

\-   multi-tenant SaaS billing

\-   unnecessary microservices

\-   Kubernetes

\-   self-hosted workers

The architecture should remain extensible for future agents.

**------------------------------------------------------------------------**

**\# 5. Authentication**

**\## 5.1 Requirement**

The dashboard uses a single private login.

There is no user registration system in V1.

Credentials are supplied through \`.env\` only.

Example:

\`\`\` env

DASHBOARD_USERNAME=your_username

DASHBOARD_PASSWORD=your_password

JWT_SECRET=replace_with_a_long_random_secret

\`\`\`

The actual values will be supplied by the owner after the product is

built.

The coding agent must create \`.env.example\`, but MUST NOT create or

guess the real \`.env\` secrets.

**\## 5.2 Login flow**

\`\`\` text

Browser

  \|

  v

/login

  \|

username + password

  \|

  v

POST /api/auth/login

  \|

compare against server-side environment variables

  \|

  v

create signed JWT session

  \|

  v

HttpOnly Secure SameSite cookie

  \|

  v

/dashboard

\`\`\`

**\## 5.3 JWT requirements**

Use a properly signed JWT.

The JWT should contain only the minimum required claims, for example:

\`\`\` json

{

  "sub": "dashboard-user",

  "iat": 1234567890,

  "exp": 1234567890

}

\`\`\`

Do not put:

\-   passwords

\-   API keys

\-   Gmail OAuth tokens

\-   private personal data

inside the JWT.

Use:

\-   HttpOnly cookie

\-   Secure cookie in production

\-   SameSite protection

\-   reasonable expiration

\-   server-side JWT verification on protected routes

**\## 5.4 Login security**

The password remains in the environment variable as requested.

Never send the configured password to the client.

Never log:

\`\`\` text

DASHBOARD_PASSWORD

JWT_SECRET

GEMINI_API_KEY

OAuth access tokens

OAuth refresh tokens

\`\`\`

Implement basic login rate limiting to reduce brute-force attempts.

**\## 5.5 Logout**

Logout must invalidate the browser session by clearing the JWT cookie.

The sidebar must contain:

\`\`\` text

Profile

Logout

\`\`\`

There is no separate account-management system in V1.

**------------------------------------------------------------------------**

**\# 6. Environment Variables**

Create:

\`\`\` text

.env.example

\`\`\`

The developer/CLI agent must implement all environment-variable

references but leave the real values empty/unconfigured.

Recommended structure:

\`\`\` env

\# Dashboard authentication

DASHBOARD_USERNAME=

DASHBOARD_PASSWORD=

JWT_SECRET=

\# Supabase

NEXT_PUBLIC_SUPABASE_URL=

NEXT_PUBLIC_SUPABASE_ANON_KEY=

SUPABASE_SERVICE_ROLE_KEY=

\# Google OAuth

GOOGLE_CLIENT_ID=

GOOGLE_CLIENT_SECRET=

GOOGLE_REDIRECT_URI=

\# AI

GEMINI_API_KEY=

\# Application

NEXT_PUBLIC_APP_URL=

CRON_SECRET=

\`\`\`

Important:

\-   \`SUPABASE_SERVICE_ROLE_KEY\` is server-only.

\-   \`GOOGLE_CLIENT_SECRET\` is server-only.

\-   \`GEMINI_API_KEY\` is server-only.

\-   \`JWT_SECRET\` is server-only.

\-   \`DASHBOARD_PASSWORD\` is server-only.

\-   Never expose server-only values through \`NEXT_PUBLIC\_\*\`.

If the multi-AI-account implementation stores encrypted provider keys in

the database, the application may additionally use a server-side

encryption key. Do not expose that key to the browser.

**------------------------------------------------------------------------**

**\# 7. Dashboard UX**

**\## 7.1 Visual direction**

The UI must look:

\-   professional

\-   clean

\-   modern

\-   minimal

\-   SaaS-like

\-   production-oriented

\-   easy to scan

\-   not overly colorful

\-   not flashy

Primary theme:

\> Dark navy blue + white

Use neutral supporting shades such as muted gray/slate for borders,

secondary text, cards, and disabled states.

Avoid excessive gradients, neon colors, glassmorphism, huge shadows, or

decorative effects.

The UI should prioritize information density and clarity.

**\## 7.2 Layout**

After login:

\`\`\` text

+---------------------------------------------------------------+

\| Sidebar            \| Main Content                             \|

\|                    \|                                          \|

\| Logo / Product     \| Page Header                              \|

\|                    \|                                          \|

\| Dashboard          \| Content                                  \|

\| Email Agent        \|                                          \|

\| Follow-up Agent    \|                                          \|

\|                    \|                                          \|

\| Future Agents      \|                                          \|

\| ----------------   \|                                          \|

\| Profile            \|                                          \|

\| Logout             \|                                          \|

+---------------------------------------------------------------+

\`\`\`

The sidebar is persistent on desktop and responsive on smaller screens.

**\## 7.3 Sidebar**

Initial navigation:

\`\`\` text

Dashboard

Email Agent

Email Follow-up Agent

\`\`\`

Future navigation placeholders should be architecturally supported, but

do not build fake functionality.

Future examples:

\`\`\` text

Job Scraper Agent

LinkedIn DM Agent

Lead Research Agent

\`\`\`

These can be added later without redesigning the navigation system.

Bottom section:

\`\`\` text

Profile

Logout

\`\`\`

**------------------------------------------------------------------------**

**\# 8. Main Dashboard**

The Dashboard is the system overview.

**\## KPI cards**

Display:

\-   Total Leads

\-   Emails Sent

\-   Pending

\-   Replies

\-   Positive Replies

\-   Follow-ups Scheduled

\-   Conversion Rate

The numbers must come from real database queries.

Do not hard-code analytics.

**\## Charts**

Useful initial charts:

1\.  Emails sent over time

2\.  Replies over time

3\.  Campaign performance

4\.  Account performance

5\.  Lead status distribution

Keep charts simple and readable.

**------------------------------------------------------------------------**

**\# 9. Email Agent**

The Email Agent is the main module.

Recommended internal navigation:

\`\`\` text

Overview

Email Accounts

Campaigns

Leads

Templates

Assets

AI Generation

Approval Queue

Analytics

Settings

\`\`\`

**------------------------------------------------------------------------**

**\# 10. Gmail Account Manager**

The application must support multiple authorized Gmail accounts.

Example:

\`\`\` text

Gmail A

Gmail B

Gmail C

\`\`\`

**\## Account card**

Each account should display:

\`\`\` text

Email: example@gmail.com

Status: Connected

Today: 34 / 100

AI: Gemini Account A

Last activity: 12:34 PM

\`\`\`

Actions:

\`\`\` text

Connect

Reconnect

Pause

Resume

Test Connection

Set Default AI

\`\`\`

**\## OAuth flow**

\`\`\` text

User clicks Connect Gmail

        \|

        v

Google OAuth authorization

        \|

        v

Google callback

        \|

        v

Store provider account information/tokens securely

        \|

        v

Mark account CONNECTED

\`\`\`

Use Gmail API rather than browser automation.

**\## Token handling**

OAuth tokens are sensitive.

They must:

\-   remain server-side

\-   never be rendered in the UI

\-   never be logged

\-   never be returned by normal API responses

\-   be refreshed when required

\-   be revoked/removed when the user disconnects an account

**------------------------------------------------------------------------**

**\# 11. AI Account Manager**

AI accounts are separate from Gmail accounts.

Initial provider:

\`\`\` text

Gemini

\`\`\`

Example:

\`\`\` text

AI Account A

Provider: Gemini

Model: configured model

Status: Active

AI Account B

Provider: Gemini

Model: configured model

Status: Active

\`\`\`

An email account can have a default AI account:

\`\`\` text

Gmail A -\> AI A

Gmail B -\> AI B

Gmail C -\> AI C

\`\`\`

But campaigns/jobs may override this mapping.

**\## AI abstraction**

Create an interface similar to:

\`\`\` ts

interface AIProvider {

  classifyLead(input: LeadClassificationInput):
Promise\<LeadClassification\>;

  generateEmail(input: EmailGenerationInput): Promise\<GeneratedEmail\>;

  classifyReply(input: ReplyClassificationInput):
Promise\<ReplyClassification\>;

}

\`\`\`

Implement:

\`\`\` text

GeminiProvider

\`\`\`

later:

\`\`\` text

OpenAIProvider

AnthropicProvider

OtherProvider

\`\`\`

Do not couple business logic directly to Gemini calls.

**------------------------------------------------------------------------**

**\# 12. Lead Management**

The Email Agent must have a dedicated Leads section.

**\## Import**

Support at minimum:

\-   CSV

\-   XLSX

The system should inspect column headers and map common fields.

Possible input columns:

\`\`\` text

email

name

first_name

last_name

company

company_name

role

job_title

domain

linkedin_url

company_url

job_url

location

source

notes

\`\`\`

Unknown columns should not crash the import.

Preserve useful extra fields as structured metadata where appropriate.

**\## Import flow**

\`\`\` text

Upload file

   \|

Validate file

   \|

Read rows

   \|

Normalize columns

   \|

Validate email

   \|

Deduplicate

   \|

Preview

   \|

User confirms import

   \|

Insert leads

\`\`\`

Show an import summary:

\`\`\` text

Rows detected: 500

Valid: 472

Invalid: 18

Duplicates: 10

Imported: 472

\`\`\`

**\## Lead table**

Columns:

\`\`\` text

Name

Email

Company

Role

Opportunity

Status

Campaign

Last Contact

Next Follow-up

Source

\`\`\`

Useful statuses:

\`\`\` text

NEW

PENDING

CLASSIFIED

GENERATED

APPROVAL_REQUIRED

APPROVED

SCHEDULED

SENDING

REACHED

REPLIED

POSITIVE

NEGATIVE

FOLLOW_UP

CONVERTED

BOUNCED

UNSUBSCRIBED

STOPPED

FAILED

\`\`\`

The exact displayed labels can be human-friendly:

\`\`\` text

Pending

Reached

Replied

Positive

Follow-up

Converted

Bounced

Stopped

\`\`\`

**\## Lead details**

Clicking a lead should show:

\-   contact information

\-   classification

\-   campaign

\-   sent emails

\-   replies

\-   follow-ups

\-   current status

\-   AI-generated content

\-   activity history

**------------------------------------------------------------------------**

**\# 13. Lead Classification**

The AI must determine the relevant opportunity type.

Possible types:

\`\`\` text

JOB

FREELANCE

REMOTE_JOB

INTERNSHIP

CLIENT_PROSPECT

GENERAL_OUTREACH

UNKNOWN

\`\`\`

Additional tags:

\`\`\` text

PYTHON

AI_ML

WEB_DEVELOPMENT

NEXT_JS

DJANGO

DATA

AMAZON

AUTOMATION

OTHER

\`\`\`

AI classification output must be structured JSON.

Example:

\`\`\` json

{

  "opportunity_type": "JOB",

  "category": "AI_ML",

  "confidence": 0.94,

  "reason": "The opportunity explicitly requests machine learning
experience."

}

\`\`\`

Do not trust arbitrary AI output blindly.

Validate the response against a schema.

**------------------------------------------------------------------------**

**\# 14. Deterministic Rules First**

Do not call AI for every decision if a reliable rule can solve it.

Preferred pipeline:

\`\`\` text

Lead

 \|

Normalize

 \|

Deterministic rules

 \|

If confident -\> use rule result

 \|

Otherwise -\> AI classification

\`\`\`

Example:

\`\`\` text

JOB + PYTHON

    -\> Python Job Template

    -\> Software Developer Resume

JOB + AI_ML

    -\> AI/ML Job Template

    -\> AI/ML Resume

REMOTE_JOB

    -\> Remote Job Template

    -\> Developer Resume

FREELANCE + WEB_DEVELOPMENT

    -\> Web Development Template

    -\> Portfolio/Web Development Asset

\`\`\`

Rules must be configurable rather than hard-coded throughout the

application.

**------------------------------------------------------------------------**

**\# 15. Template Manager**

Templates are reusable.

Template fields:

\`\`\` text

Name

Type

Subject

Body

Tags

Active

Created At

Updated At

\`\`\`

Example template types:

\`\`\` text

Python Job

AI/ML Job

Remote Job

Freelance Web Development

General Introduction

\`\`\`

Use placeholders such as:

\`\`\` text

{{first_name}}

{{company}}

{{role}}

{{sender_name}}

\`\`\`

The template engine must safely replace known variables.

Do not allow arbitrary code execution through template variables.

**------------------------------------------------------------------------**

**\# 16. Asset / Resume Manager**

Assets include:

\-   resumes

\-   CVs

\-   portfolio PDFs

\-   company decks

\-   other approved outreach attachments

Each asset should have:

\`\`\` text

Name

Type

Storage Path

Description

Tags

Active

Created At

\`\`\`

Example:

\`\`\` text

AI ML Resume

Tags:

AI, ML, Python, PyTorch

Developer Resume

Tags:

Python, Django, Next.js, React

\`\`\`

The matching engine can select an asset based on campaign/rules.

**------------------------------------------------------------------------**

**\# 17. AI Email Generation**

The AI receives only the information needed for generation.

Example input:

\`\`\` json

{

  "lead": {

    "name": "John",

    "company": "Example",

    "role": "AI Engineer",

    "job_url": "..."

  },

  "classification": {

    "opportunity_type": "JOB",

    "category": "AI_ML"

  },

  "template": {

    "subject": "...",

    "body": "..."

  },

  "asset": {

    "name": "AI/ML Resume"

  }

}

\`\`\`

The AI must produce:

\`\`\` json

{

  "subject": "...",

  "body": "...",

  "personalization_summary": "...",

  "confidence": 0.92

}

\`\`\`

**\## AI rules**

The model must:

\-   preserve truthful information

\-   never invent work experience

\-   never invent qualifications

\-   never invent company details

\-   never claim an interview or relationship that does not exist

\-   keep personalization relevant

\-   follow the selected template's intent

\-   avoid unnecessary long emails

\-   avoid spammy language

\-   not change factual resume information

The generated result must be stored before sending.

**------------------------------------------------------------------------**

**\# 18. Approval Queue**

Do not make V1 automatically send AI-generated messages immediately.

Recommended flow:

\`\`\` text

Lead

 -\> Classified

 -\> Template/Asset matched

 -\> AI generated

 -\> Approval Queue

 -\> Human approves

 -\> Scheduled

 -\> Sent

\`\`\`

Approval UI should show:

\`\`\` text

Lead

Company

Opportunity

Selected Template

Selected Resume

Subject

Generated Email

Sending Account

AI Account

Scheduled Time

\`\`\`

Actions:

\`\`\` text

Approve

Edit

Regenerate

Reject

Skip

\`\`\`

This provides a safety layer against bad AI output.

**------------------------------------------------------------------------**

**\# 19. Campaign Manager**

Campaign fields:

\`\`\` text

Name

Description

Status

Daily Limit

Email Account

AI Account

Template

Default Asset

Follow-up Enabled

Timezone

Created At

\`\`\`

Campaign statuses:

\`\`\` text

DRAFT

ACTIVE

PAUSED

COMPLETED

ARCHIVED

\`\`\`

A campaign may contain many leads.

**------------------------------------------------------------------------**

**\# 20. Outreach Launch Flow**

The main outreach flow should be simple.

Example:

\`\`\` text

Email Agent

    \|

    +-- Select Gmail Account

    \|

    +-- Select Campaign

    \|

    +-- Select Leads

    \|

    +-- Confirm Template / Auto Match

    \|

    +-- Confirm Resume / Auto Match

    \|

    +-- Daily Sending Limit

    \|

    +-- Personalization ON/OFF

    \|

    +-- Follow-ups ON/OFF

    \|

    +-- Start Outreach

\`\`\`

If the Gmail account has a mapped AI account, select that AI

automatically.

Allow manual override if needed.

**------------------------------------------------------------------------**

**\# 21. Queue Architecture**

Never send the entire batch synchronously in one HTTP request.

Use a persistent database-backed queue.

Core table:

\`\`\` text

email_queue

\`\`\`

Example fields:

\`\`\` text

id

campaign_id

lead_id

email_account_id

ai_account_id

template_id

asset_id

subject

body

scheduled_at

status

attempt_count

last_error

sent_at

provider_message_id

thread_id

created_at

updated_at

\`\`\`

Statuses:

\`\`\` text

DRAFT

GENERATED

APPROVED

SCHEDULED

PROCESSING

SENT

FAILED

BOUNCED

STOPPED

\`\`\`

**------------------------------------------------------------------------**

**\# 22. Queue Processing**

The worker/scheduler should:

1\.  Find due jobs.

2\.  Lock/claim them safely.

3\.  Check campaign status.

4\.  Check account status.

5\.  Check daily account limit.

6\.  Check duplicate-send protection.

7\.  Send through the exact selected Gmail account.

8\.  Record provider message/thread IDs.

9\.  Update lead status.

10\. Schedule follow-up if enabled.

11\. Release/finish the job.

12\. Retry temporary failures using bounded retries.

Do not process the same queue row twice.

Use database-safe claiming/locking or an equivalent idempotent

mechanism.

**------------------------------------------------------------------------**

**\# 23. Duplicate Protection**

Before sending:

\`\`\` text

Has this lead already received this campaign sequence?

\`\`\`

If yes:

\`\`\` text

Do not send again.

\`\`\`

Recommended uniqueness concept:

\`\`\` text

campaign_id + lead_id + sequence_number

\`\`\`

Also check for previously recorded provider message activity.

**------------------------------------------------------------------------**

**\# 24. Sending Limits**

The system must support limits at multiple levels:

\`\`\` text

Global daily limit

Per Gmail account daily limit

Per campaign daily limit

\`\`\`

Example:

\`\`\` text

Global: 100/day

Gmail A: 35/day

Gmail B: 35/day

Gmail C: 30/day

\`\`\`

These are application limits, not a replacement for Gmail's actual

limits.

The system must never intentionally exceed provider limits.

If a provider account becomes unavailable or reaches a provider limit:

\`\`\` text

Pause sending for that account

Preserve queue

Show warning

Continue only when safe/allowed

\`\`\`

Do not automatically switch accounts merely to bypass a provider

restriction.

**------------------------------------------------------------------------**

**\# 25. Scheduling**

The application must support scheduled sending.

Each queue item contains:

\`\`\` text

scheduled_at

\`\`\`

The scheduler should process due items.

Do not depend on a single long-running browser session.

The implementation should be compatible with serverless/cloud

deployment.

For V1, scheduling can be coarse enough to process batches of due emails

rather than requiring second-level precision.

The product goal is reliable cloud execution, not exact second-by-second

sending.

**------------------------------------------------------------------------**

**\# 26. 24/7 Cloud Operation**

The user should not need to keep their PC running.

The system should be designed around:

\`\`\` text

Vercel

\+

Supabase

\+

Gmail API

\+

scheduled/server-side processing

\`\`\`

The architecture must not require a locally running Python process.

Important:

Free hosting plans have execution, cron, quota, and inactivity

limitations. Therefore the code must not falsely assume an

always-running server.

Build the queue and processing logic so that jobs are durable and can

resume after delayed execution.

**------------------------------------------------------------------------**

**\# 27. Follow-up Agent**

The sidebar must include:

\`\`\` text

Email Follow-up Agent

\`\`\`

This is a separate future-facing agent module but should be implemented

sufficiently for the email workflow.

Default sequence:

\`\`\` text

Day 0 -\> Initial Email

Day 4 -\> Follow-up #1

Day 9 -\> Follow-up #2

\`\`\`

These intervals should be configurable.

**\## Critical rule**

If a lead replies:

\`\`\` text

STOP ALL FUTURE FOLLOW-UPS

\`\`\`

This must happen automatically.

Statuses:

\`\`\` text

FOLLOW_UP_SCHEDULED

FOLLOW_UP_SENT

FOLLOW_UP_STOPPED

\`\`\`

**------------------------------------------------------------------------**

**\# 28. Reply Processing**

The system should periodically inspect connected Gmail accounts for new

relevant messages.

For each reply:

1\.  Identify thread.

2\.  Match to existing outreach.

3\.  Store reply.

4\.  Update lead.

5\.  Stop pending follow-ups.

6\.  Classify reply using AI.

7\.  Update analytics.

Reply classifications:

\`\`\` text

POSITIVE

INTERESTED

REQUEST_FOR_CV

REQUEST_FOR_CALL

FOLLOW_UP_LATER

NEGATIVE

NOT_RELEVANT

AUTO_REPLY

UNKNOWN

\`\`\`

Example:

\`\`\` json

{

  "classification": "REQUEST_FOR_CALL",

  "confidence": 0.91

}

\`\`\`

**------------------------------------------------------------------------**

**\# 29. Suggested Reply**

V1 may generate a suggested reply but should not automatically send it.

Flow:

\`\`\` text

Reply received

   \|

AI classification

   \|

Suggested response

   \|

Human approval

   \|

Send

\`\`\`

This keeps the system safe and controllable.

**------------------------------------------------------------------------**

**\# 30. Analytics**

Analytics must be derived from actual database records.

**\## Global metrics**

\`\`\` text

Total Leads

Generated

Approved

Sent

Replies

Positive Replies

Interviews / Calls

Conversions

Reply Rate

Positive Reply Rate

Conversion Rate

\`\`\`

Definitions:

\`\`\` text

Reply Rate = Replies / Sent

Positive Reply Rate = Positive Replies / Sent

Conversion Rate = Conversions / Sent

\`\`\`

Protect against division by zero.

**\## Per Gmail account**

Show:

\`\`\` text

Account

Sent

Replies

Positive

Reply Rate

Failures

\`\`\`

**\## Per campaign**

Show:

\`\`\` text

Campaign

Leads

Sent

Replies

Positive

Follow-ups

Conversions

\`\`\`

**------------------------------------------------------------------------**

**\# 31. Activity Log**

Create an immutable-style activity/event history.

Events can include:

\`\`\` text

LEAD_IMPORTED

LEAD_CLASSIFIED

EMAIL_GENERATED

EMAIL_APPROVED

EMAIL_SCHEDULED

EMAIL_SENT

EMAIL_FAILED

REPLY_RECEIVED

REPLY_CLASSIFIED

FOLLOWUP_SCHEDULED

FOLLOWUP_SENT

FOLLOWUP_STOPPED

CAMPAIGN_STARTED

CAMPAIGN_PAUSED

ACCOUNT_CONNECTED

ACCOUNT_DISCONNECTED

\`\`\`

This is important for debugging.

**------------------------------------------------------------------------**

**\# 32. Database Schema**

Use PostgreSQL with proper foreign keys and indexes.

**\## users**

Although authentication is environment-based, create a minimal logical

owner record if useful for data ownership.

\`\`\` text

id

email

created_at

\`\`\`

For V1 with exactly one dashboard user, this can represent the owner.

Do not create public signup.

**\## email_accounts**

\`\`\` text

id

user_id

email

provider

provider_account_id

oauth_credentials_encrypted

status

daily_limit

sent_today

last_sent_at

created_at

updated_at

\`\`\`

**\## ai_accounts**

\`\`\` text

id

user_id

provider

name

model

api_key_encrypted

status

requests_today

tokens_today

last_reset_at

created_at

updated_at

\`\`\`

**\## account_ai_config**

\`\`\` text

email_account_id

ai_account_id

is_default

created_at

\`\`\`

**\## campaigns**

\`\`\` text

id

user_id

name

description

status

daily_limit

default_template_id

default_asset_id

followup_enabled

timezone

created_at

updated_at

\`\`\`

**\## leads**

\`\`\` text

id

user_id

email

name

first_name

last_name

company

role

domain

linkedin_url

company_url

job_url

location

source

opportunity_type

category

classification_confidence

metadata

status

created_at

updated_at

\`\`\`

**\## templates**

\`\`\` text

id

user_id

name

type

subject_template

body_template

tags

active

created_at

updated_at

\`\`\`

**\## assets**

\`\`\` text

id

user_id

name

type

storage_path

description

tags

active

created_at

updated_at

\`\`\`

**\## rules**

\`\`\` text

id

campaign_id

priority

condition_json

template_id

asset_id

active

created_at

updated_at

\`\`\`

**\## campaign_leads**

Use a join table if a lead can participate in multiple campaigns.

\`\`\` text

id

campaign_id

lead_id

status

created_at

updated_at

\`\`\`

**\## email_queue**

\`\`\` text

id

campaign_id

lead_id

email_account_id

ai_account_id

template_id

asset_id

sequence_number

subject

body

scheduled_at

status

attempt_count

last_error

sent_at

provider_message_id

thread_id

created_at

updated_at

\`\`\`

**\## emails**

\`\`\` text

id

campaign_id

lead_id

email_account_id

sequence_number

provider_message_id

thread_id

subject

body

sent_at

status

created_at

\`\`\`

**\## email_events**

\`\`\` text

id

email_id

event_type

event_timestamp

metadata

created_at

\`\`\`

**\## replies**

\`\`\` text

id

lead_id

email_id

provider_message_id

thread_id

content

classification

confidence

received_at

created_at

\`\`\`

**\## followups**

\`\`\` text

id

campaign_id

lead_id

email_account_id

ai_account_id

sequence

scheduled_at

status

sent_at

created_at

updated_at

\`\`\`

**\## outreach_jobs**

\`\`\` text

id

user_id

email_account_id

ai_account_id

campaign_id

status

total

processed

failed

remaining

started_at

completed_at

last_error

created_at

updated_at

\`\`\`

**------------------------------------------------------------------------**

**\# 33. Indexes**

At minimum consider indexes for:

\`\`\` text

leads.email

leads.status

leads.user_id

campaign_leads.campaign_id

campaign_leads.lead_id

email_queue.status

email_queue.scheduled_at

email_queue.email_account_id

email_queue.campaign_id

emails.lead_id

emails.thread_id

replies.thread_id

followups.status

followups.scheduled_at

\`\`\`

Add unique constraints where appropriate.

**------------------------------------------------------------------------**

**\# 34. Row-Level Security**

If Supabase is used directly from the client, enable RLS.

The application must ensure the dashboard user can only access their own

data.

Server-side service-role operations must still perform explicit

ownership checks.

Never rely solely on frontend restrictions.

**------------------------------------------------------------------------**

**\# 35. API Structure**

Suggested API endpoints:

**\## Authentication**

\`\`\` text

POST /api/auth/login

POST /api/auth/logout

GET  /api/auth/session

\`\`\`

**\## Gmail**

\`\`\` text

GET  /api/gmail/connect

GET  /api/gmail/callback

GET  /api/gmail/accounts

POST /api/gmail/accounts/:id/test

POST /api/gmail/accounts/:id/pause

POST /api/gmail/accounts/:id/resume

DELETE /api/gmail/accounts/:id

\`\`\`

**\## AI**

\`\`\` text

GET  /api/ai/accounts

POST /api/ai/accounts

POST /api/ai/accounts/:id/test

PATCH /api/ai/accounts/:id

DELETE /api/ai/accounts/:id

\`\`\`

**\## Leads**

\`\`\` text

GET    /api/leads

POST   /api/leads/import

GET    /api/leads/:id

PATCH  /api/leads/:id

DELETE /api/leads/:id

\`\`\`

**\## Campaigns**

\`\`\` text

GET    /api/campaigns

POST   /api/campaigns

GET    /api/campaigns/:id

PATCH  /api/campaigns/:id

DELETE /api/campaigns/:id

POST   /api/campaigns/:id/start

POST   /api/campaigns/:id/pause

\`\`\`

**\## Templates**

\`\`\` text

GET    /api/templates

POST   /api/templates

PATCH  /api/templates/:id

DELETE /api/templates/:id

\`\`\`

**\## Assets**

\`\`\` text

GET    /api/assets

POST   /api/assets/upload

DELETE /api/assets/:id

\`\`\`

**\## Generation**

\`\`\` text

POST /api/ai/classify-lead

POST /api/ai/generate-email

POST /api/ai/regenerate-email

\`\`\`

**\## Approval**

\`\`\` text

GET   /api/approvals

POST  /api/approvals/:id/approve

POST  /api/approvals/:id/reject

PATCH /api/approvals/:id

\`\`\`

**\## Outreach**

\`\`\` text

POST /api/outreach/start

POST /api/outreach/pause

POST /api/outreach/resume

POST /api/outreach/stop

GET  /api/outreach/jobs

\`\`\`

**\## Follow-ups**

\`\`\` text

GET  /api/followups

POST /api/followups/:id/stop

\`\`\`

**\## Analytics**

\`\`\` text

GET /api/analytics/overview

GET /api/analytics/campaigns

GET /api/analytics/accounts

\`\`\`

**------------------------------------------------------------------------**

**\# 36. Repository & Server Architecture**

The project must use a clean, modular repository structure designed as a
multi-agent platform from the beginning.

The repository is NOT a single flat Next.js application. Separate the
frontend, backend/domain logic, database migrations, shared code, and
documentation.

Recommended repository structure:

``` text
Agents/
│
├── frontend/                         # Next.js dashboard application
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/
│   │   │   │   └── login/
│   │   │   ├── (dashboard)/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── email-agent/
│   │   │   │   ├── follow-up-agent/
│   │   │   │   └── settings/
│   │   │   └── api/                  # Thin API/route layer only
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   ├── sidebar/
│   │   │   ├── dashboard/
│   │   │   ├── email-agent/
│   │   │   ├── leads/
│   │   │   ├── campaigns/
│   │   │   ├── templates/
│   │   │   ├── assets/
│   │   │   ├── approvals/
│   │   │   ├── analytics/
│   │   │   └── ui/
│   │   ├── lib/
│   │   │   └── client/               # Browser-safe utilities only
│   │   └── types/
│   ├── public/
│   ├── package.json
│   └── next.config.mjs
│
├── backend/                           # Server-only application/domain logic
│   ├── auth/
│   ├── agents/
│   │   ├── email/
│   │   └── follow-up/
│   ├── gmail/
│   ├── ai/
│   ├── leads/
│   ├── campaigns/
│   ├── templates/
│   ├── assets/
│   ├── classification/
│   ├── generation/
│   ├── queue/
│   ├── scheduler/
│   ├── followups/
│   ├── replies/
│   ├── analytics/
│   ├── db/
│   ├── security/
│   └── providers/
│
├── database/                          # Database source of truth
│   ├── migrations/
│   ├── seed/
│   └── README.md
│
├── shared/                            # Code safely shared by frontend/backend
│   ├── types/
│   ├── schemas/
│   └── constants/
│
├── docs/
│
├── .env.example
├── .gitignore
├── README.md
├── DECISIONS.md
└── AI_Email_Outreach_Agent_Specification.md
```

### 36.1 Architectural responsibilities

**frontend/** - Contains the Next.js App Router application and UI. -
Handles pages, layouts, components, forms, tables, dialogs, and
browser-safe client utilities. - Must not contain Gmail OAuth secrets,
Gemini API keys, Supabase service role keys, encryption keys, or other
server-only credentials.

**backend/** - Contains all server-only business logic and provider
integrations. - Contains the Email Agent and Email Follow-up Agent as
separate modules. - Contains Gmail, Gemini, queue, scheduler, reply
processing, analytics, classification, and generation services. -
Provider-specific code must remain isolated from general business logic.

**database/** - Contains Supabase/PostgreSQL migrations and
database-related definitions. - Database changes must be represented
through migrations rather than undocumented manual changes.

**shared/** - Contains only code that is genuinely safe and useful to
share between frontend and backend, such as Zod schemas, shared
TypeScript types, and constants. - Never place secrets or server-only
provider clients here.

### 36.2 Next.js API boundary

The Next.js `frontend/src/app/api/` directory is the HTTP/API boundary.

Route handlers should remain thin:

``` text
HTTP Request
    |
    v
frontend/src/app/api/
    |
    v
backend/
    |
    +--> database
    +--> Gmail provider
    +--> AI provider
    +--> queue/scheduler
    +--> business logic
```

Do not put substantial business logic directly inside route handlers.

This keeps the UI/API layer separate from the backend/domain layer while
remaining compatible with the specified Vercel + Next.js deployment
model.

### 36.3 Agent architecture

Agents are first-class modules.

Initial agents:

``` text
backend/agents/
├── email/
└── follow-up/
```

Future agents may later be added without restructuring the existing
application:

``` text
backend/agents/
├── email/
├── follow-up/
├── job-scraper/          # future
├── lead-research/        # future
└── social-dm/            # future
```

Do NOT implement these future agents now.

Each agent should keep its own domain-specific services, workflows, and
business logic where practical. Shared functionality belongs in
appropriate backend services or `shared/`, not duplicated between
agents.

The frontend navigation must also be extensible so additional agents can
be added later without redesigning the dashboard architecture.

### 36.4 Dependency boundaries

Follow these rules:

``` text
Frontend UI
    ↓
API Route Handlers
    ↓
Backend Services / Agents
    ↓
Providers / Database
```

-   Frontend must not directly import server-only backend modules.
-   Backend must not depend on browser-only APIs.
-   Provider SDK calls must remain inside provider/service modules.
-   Database access must remain inside backend/database modules.
-   Shared code must remain environment-safe.
-   Avoid circular dependencies between agents.
-   Do not create unnecessary microservices or separate deployable
    servers.

### 36.5 Current implementation migration rule

Some initial scaffolding may already exist in the repository root
because implementation has already started.

Do NOT delete or restart completed work unnecessarily.

Move/refactor existing files into the structure above where appropriate,
preserving working functionality. Update import paths and configuration
as required.

The final repository must follow this structure even if Phase 1
scaffolding was initially created in a flatter layout.

### 36.6 Deployment compatibility

The repository structure must remain compatible with the specified cloud
deployment:

``` text
Vercel
  └── Next.js frontend + API route boundary
          └── backend server-only modules
                    ├── Supabase
                    ├── Gmail API
                    └── Gemini
```

Do not introduce a self-hosted backend server, Docker-based worker, or
microservice architecture unless explicitly requested later.

Keep queue/scheduler logic durable and cloud-compatible as defined in
the Queue Architecture and 24/7 Cloud Operation sections.

Keep provider-specific logic isolated.

**------------------------------------------------------------------------**

# 37. Gmail Service Abstraction\*\*

Create a Gmail service such as:

\`\`\` ts

interface EmailProvider {

  sendEmail(input: SendEmailInput): Promise\<SendEmailResult\>;

  listMessages(input: ListMessagesInput): Promise\<Message\[\]\>;

  getMessage(input: GetMessageInput): Promise\<Message\>;

}

\`\`\`

Then:

\`\`\` text

GmailProvider

\`\`\`

implements it.

Future providers can be added without rewriting campaign logic.

**------------------------------------------------------------------------**

**\# 38. Account Router**

Create an explicit account router.

Input:

\`\`\` text

campaign_id

lead_id

email_account_id

ai_account_id

\`\`\`

The router must:

1\.  Validate ownership.

2\.  Load the selected Gmail account.

3\.  Load the selected AI account.

4\.  Confirm both are active.

5\.  Obtain the required provider credentials server-side.

6\.  Send/generate using those exact accounts.

Never infer the sending account from the current browser session.

Never use a random account.

**------------------------------------------------------------------------**

**\# 39. AI Usage and Quotas**

AI usage must be tracked.

Store:

\`\`\` text

requests_today

tokens_today

last_reset_at

\`\`\`

Before generation:

\`\`\` text

Is this AI account available?

Does it have sufficient configured quota?

\`\`\`

If not:

\`\`\` text

Do not generate.

Do not send incomplete content.

Mark job as WAITING_AI or FAILED with a clear reason.

\`\`\`

Use deterministic classification before AI where possible to reduce AI

usage.

Cache/reuse classification results when the lead data has not changed.

**------------------------------------------------------------------------**

**\# 40. Error Handling**

Every external provider call must have controlled error handling.

Possible categories:

\`\`\` text

AUTH_ERROR

RATE_LIMIT

QUOTA_EXCEEDED

TEMPORARY_PROVIDER_ERROR

INVALID_REQUEST

INVALID_TOKEN

NETWORK_ERROR

UNKNOWN_ERROR

\`\`\`

Do not endlessly retry.

Use bounded retries, for example:

\`\`\` text

Attempt 1

wait

Attempt 2

wait

Attempt 3

fail

\`\`\`

The exact delay strategy can use exponential backoff with jitter.

Store a safe human-readable \`last_error\`.

Never store raw secrets in errors.

**------------------------------------------------------------------------**

**\# 41. Idempotency**

Every important operation should be safe to retry.

Especially:

\-   email sending

\-   queue processing

\-   follow-up scheduling

\-   reply processing

Before sending, verify the queue item's current state.

Only:

\`\`\` text

APPROVED

SCHEDULED

\`\`\`

items should become:

\`\`\` text

PROCESSING

\`\`\`

Then:

\`\`\` text

PROCESSING -\> SENT

\`\`\`

or:

\`\`\` text

PROCESSING -\> FAILED

\`\`\`

Avoid:

\`\`\` text

SENT -\> SENT

\`\`\`

duplicate operations.

**------------------------------------------------------------------------**

**\# 42. Lead Status Lifecycle**

Recommended:

\`\`\` text

NEW

 \|

PENDING

 \|

CLASSIFIED

 \|

GENERATED

 \|

APPROVAL_REQUIRED

 \|

APPROVED

 \|

SCHEDULED

 \|

REACHED

 \|

REPLIED

 \|

POSITIVE / NEGATIVE

 \|

CONVERTED

\`\`\`

Alternative terminal/exception states:

\`\`\` text

BOUNCED

UNSUBSCRIBED

STOPPED

FAILED

\`\`\`

The UI may display simplified names while the database retains precise

states.

**------------------------------------------------------------------------**

**\# 43. Import Validation**

For each lead:

1\.  Normalize email casing.

2\.  Trim whitespace.

3\.  Validate basic email format.

4\.  Reject obviously invalid addresses.

5\.  Deduplicate within the uploaded file.

6\.  Deduplicate against existing leads.

7\.  Show preview before committing.

Never silently discard data.

Provide an import report.

**------------------------------------------------------------------------**

**\# 44. File Upload Security**

Allowed initial file types:

\`\`\` text

.csv

.xlsx

.pdf

.docx

\`\`\`

For lead imports only:

\`\`\` text

.csv

.xlsx

\`\`\`

For assets:

\`\`\` text

.pdf

.docx

\`\`\`

Validate file type and size.

Do not execute uploaded files.

Generate safe storage paths.

Do not use original filenames directly as database paths without

sanitization.

**------------------------------------------------------------------------**

**\# 45. UI Components**

Build reusable components:

\`\`\` text

Sidebar

Topbar

PageHeader

StatCard

DataTable

StatusBadge

AccountCard

CampaignCard

LeadTable

LeadDetailsDrawer

ImportDialog

TemplateEditor

AssetUploader

ApprovalCard

EmailPreview

AnalyticsCard

Chart

ConfirmDialog

Toast

EmptyState

LoadingState

ErrorState

\`\`\`

**------------------------------------------------------------------------**

**\# 46. Dashboard States**

Every page must handle:

\`\`\` text

Loading

Empty

Success

Error

\`\`\`

Example:

No Gmail accounts:

\`\`\` text

No Gmail accounts connected.

Connect a Gmail account to start outreach.

\`\`\`

No leads:

\`\`\` text

No leads yet.

Upload a CSV or XLSX file to import leads.

\`\`\`

No campaigns:

\`\`\` text

Create your first campaign to begin outreach.

\`\`\`

**------------------------------------------------------------------------**

**\# 47. Email Preview**

Email preview should look like a realistic email.

Show:

\`\`\` text

From

To

Subject

Body

Attachment

Sending Account

Scheduled Time

\`\`\`

Do not expose OAuth credentials.

**------------------------------------------------------------------------**

**\# 48. Settings**

Initial settings:

\`\`\` text

Application

Sending defaults

AI defaults

Follow-up defaults

Timezone

Security

\`\`\`

Security should show:

\`\`\` text

Dashboard authentication: Environment configured

\`\`\`

Do not display the actual password.

**------------------------------------------------------------------------**

**\# 49. Profile Section**

The profile area is intentionally minimal.

Show:

\`\`\` text

Profile

Dashboard User

Session Status

Logout

\`\`\`

No profile editing is required in V1.

**------------------------------------------------------------------------**

**\# 50. Future Agent Architecture**

The sidebar must be designed as an extensible registry.

Conceptually:

\`\`\` ts

const agents = \[

  {

    id: "dashboard",

    name: "Dashboard",

    href: "/dashboard"

  },

  {

    id: "email-agent",

    name: "Email Agent",

    href: "/email-agent"

  },

  {

    id: "follow-up-agent",

    name: "Email Follow-up Agent",

    href: "/follow-up-agent"

  }

\];

\`\`\`

Future entries can be added:

\`\`\` text

Job Scraper Agent

Lead Research Agent

LinkedIn DM Agent

\`\`\`

Do not hard-code the entire sidebar layout into unrelated components.

**------------------------------------------------------------------------**

**\# 51. Production Principles**

The CLI coding agent must follow these rules.

**\## Type safety**

Use TypeScript strictly.

Avoid:

\`\`\` ts

any

\`\`\`

unless unavoidable and documented.

**\## Validation**

Use schema validation for:

\-   API inputs

\-   AI outputs

\-   imports

\-   environment variables

\-   provider responses where practical

**\## Separation of concerns**

Do not put:

\-   Gmail logic inside React components

\-   AI prompts inside random route handlers

\-   SQL scattered throughout UI files

\-   authentication logic inside visual components

Use service modules.

**\## Secrets**

Never expose secrets to the client.

**\## Logging**

Use structured logs.

Never log:

\-   passwords

\-   JWT secrets

\-   OAuth tokens

\-   API keys

\-   full authorization headers

**------------------------------------------------------------------------**

**\# 52. Prompt Engineering Rules**

AI prompts should be versioned in code.

Example:

\`\`\` text

lib/ai/prompts/

  classify-lead.ts

  generate-email.ts

  classify-reply.ts

\`\`\`

Do not construct huge prompts inside UI components.

AI prompts must explicitly state:

\-   use only supplied facts

\-   do not invent experience

\-   do not invent relationships

\-   return the requested JSON schema

\-   keep outreach professional

\-   follow selected template intent

**------------------------------------------------------------------------**

**\# 53. AI JSON Validation**

Never directly trust:

\`\`\` text

JSON.parse(model_output)

\`\`\`

without validation.

Use a schema.

Example concept:

\`\`\` ts

GeneratedEmailSchema.parse(modelOutput)

\`\`\`

If invalid:

\`\`\` text

retry once with correction prompt

\`\`\`

If still invalid:

\`\`\` text

mark generation failed

\`\`\`

Do not send malformed output.

**------------------------------------------------------------------------**

**\# 54. Sending Safety**

The application is intended for legitimate, relevant outreach.

Implement:

\-   configurable daily limits

\-   approval before initial AI-generated sends

\-   duplicate prevention

\-   reply detection

\-   follow-up stopping on reply

\-   unsubscribe/stop status

\-   account pause

\-   campaign pause

\-   global pause

\-   error visibility

Do not implement systems intended to evade anti-spam or provider

enforcement.

**------------------------------------------------------------------------**

**\# 55. Global Emergency Controls**

The dashboard should have a clear way to:

\`\`\` text

Pause All Outreach

Resume All Outreach

\`\`\`

When globally paused:

\`\`\` text

No email may be sent.

\`\`\`

Existing queued emails remain stored.

**------------------------------------------------------------------------**

**\# 56. Campaign Controls**

Each campaign should support:

\`\`\` text

Start

Pause

Resume

Stop

\`\`\`

Pause:

\`\`\` text

No new email is sent.

Existing queue remains.

\`\`\`

Stop:

\`\`\` text

Future unsent items are cancelled/stopped.

\`\`\`

Do not delete historical records.

**------------------------------------------------------------------------**

**\# 57. Account Controls**

Each Gmail account:

\`\`\` text

Connected

Paused

Disconnected

Error

\`\`\`

If account status is:

\`\`\` text

PAUSED

ERROR

DISCONNECTED

\`\`\`

the queue must not send through that account.

**------------------------------------------------------------------------**

**\# 58. Data Retention**

Do not delete email history automatically in V1.

Historical records are useful for analytics and debugging.

If cleanup is introduced later, it must be explicit and configurable.

**------------------------------------------------------------------------**

**\# 59. Deployment**

Expected architecture:

\`\`\` text

Git Repository

      \|

      v

Vercel

      \|

      +---- Next.js UI

      \|

      +---- Server API

      \|

      v

Supabase

      \|

      +---- PostgreSQL

      +---- Storage

      \|

      v

Google

      \|

      +---- Gmail API

      +---- OAuth

      \|

      v

Gemini API

\`\`\`

The user's computer is not part of the runtime architecture.

**------------------------------------------------------------------------**

**\# 60. \`.env\` Ownership**

The coding agent must build the entire product without requiring the

real credentials.

At completion, the owner should only need to fill:

\`\`\` text

.env

\`\`\`

with:

\`\`\` text

Dashboard credentials

JWT secret

Supabase credentials

Google OAuth credentials

Gemini credentials

Application URL

Cron/worker secret where required

\`\`\`

The application must fail gracefully with clear setup errors if an

environment variable is missing.

Example:

\`\`\` text

Missing GOOGLE_CLIENT_ID.

Configure the environment variable before connecting Gmail.

\`\`\`

Never display the actual secret.

**------------------------------------------------------------------------**

**\# 61. Environment Validation**

At server startup/request boundaries, validate required environment

variables.

Use separate groups:

\`\`\` text

AUTH_ENV

SUPABASE_ENV

GOOGLE_ENV

AI_ENV

APP_ENV

\`\`\`

Avoid crashing unrelated dashboard pages merely because Gmail is not

configured.

For example:

\-   Dashboard can load with Gmail disconnected.

\-   Gmail connection page should explain missing Google configuration.

\-   AI generation should explain missing AI configuration.

**------------------------------------------------------------------------**

**\# 62. Development Sequence**

The CLI agent should build in this order.

**\## Phase 1: Foundation**

\-   initialize Next.js

\-   TypeScript

\-   Tailwind

\-   shadcn/ui

\-   project structure

\-   environment validation

\-   dark navy/white theme

\-   sidebar

\-   login page

\-   JWT authentication

\-   protected dashboard routes

\-   logout

**\## Phase 2: Database**

\-   Supabase setup

\-   migrations

\-   tables

\-   indexes

\-   constraints

\-   RLS

\-   typed database access

**\## Phase 3: Lead Management**

\-   CSV import

\-   XLSX import

\-   validation

\-   deduplication

\-   lead table

\-   lead detail view

\-   statuses

**\## Phase 4: Campaigns/Templates/Assets**

\-   campaign CRUD

\-   template CRUD

\-   asset upload

\-   rule management

\-   matching engine

**\## Phase 5: Gmail**

\-   Google OAuth

\-   account connection

\-   secure token handling

\-   Gmail provider

\-   test send

\-   account management

**\## Phase 6: AI**

\-   provider abstraction

\-   Gemini provider

\-   classification

\-   structured output validation

\-   email generation

\-   regeneration

\-   AI account management

**\## Phase 7: Approval + Queue**

\-   approval queue

\-   queue table

\-   account router

\-   scheduler

\-   sending service

\-   idempotency

\-   retries

\-   limits

**\## Phase 8: Follow-ups**

\-   follow-up schedules

\-   reply detection

\-   stop-on-reply

\-   follow-up queue

**\## Phase 9: Analytics**

\-   overview

\-   account analytics

\-   campaign analytics

\-   charts

\-   activity log

**\## Phase 10: Production Hardening**

\-   security review

\-   rate limiting

\-   error handling

\-   logs

\-   validation

\-   loading/empty/error states

\-   deployment configuration

\-   documentation

\-   \`.env.example\`

**------------------------------------------------------------------------**

**\# 63. Acceptance Criteria**

The product is considered V1-complete only when all of the following

work.

**\## Authentication**

\-   \[ \] \`/login\` exists.

\-   \[ \] Username comes from environment.

\-   \[ \] Password comes from environment.

\-   \[ \] JWT is signed using environment secret.

\-   \[ \] JWT is stored in a secure HttpOnly cookie.

\-   \[ \] Protected routes reject unauthenticated users.

\-   \[ \] Logout clears the session.

\-   \[ \] Password and JWT secret never reach the browser.

**\## Dashboard**

\-   \[ \] Dark navy/white professional theme.

\-   \[ \] Sidebar works.

\-   \[ \] Dashboard works.

\-   \[ \] Email Agent navigation works.

\-   \[ \] Email Follow-up Agent navigation works.

\-   \[ \] Profile area exists.

\-   \[ \] Logout works.

\-   \[ \] Navigation is extensible.

**\## Gmail**

\-   \[ \] Multiple Gmail accounts can be connected.

\-   \[ \] OAuth is used.

\-   \[ \] Gmail passwords are never requested/stored.

\-   \[ \] Account status is visible.

\-   \[ \] Accounts can be paused.

\-   \[ \] Exact selected account is used for sending.

**\## AI**

\-   \[ \] AI provider is abstracted.

\-   \[ \] Gemini implementation works.

\-   \[ \] AI account mapping works.

\-   \[ \] Classification output is validated.

\-   \[ \] Email output is validated.

\-   \[ \] AI cannot invent user experience through application logic.

**\## Leads**

\-   \[ \] CSV import works.

\-   \[ \] XLSX import works.

\-   \[ \] Preview works.

\-   \[ \] Invalid emails are identified.

\-   \[ \] Duplicates are handled.

\-   \[ \] Leads appear in database.

\-   \[ \] Lead status is visible.

\-   \[ \] Lead details show history.

**\## Templates/Assets**

\-   \[ \] Templates can be created/edited.

\-   \[ \] Assets can be uploaded.

\-   \[ \] Rules can select templates/assets.

\-   \[ \] AI fallback works when deterministic rules cannot classify.

**\## Outreach**

\-   \[ \] Campaign can be created.

\-   \[ \] Leads can be assigned.

\-   \[ \] Email can be generated.

\-   \[ \] Approval is required before initial sending.

\-   \[ \] Approved email enters queue.

\-   \[ \] Queue is persistent.

\-   \[ \] Duplicate sends are prevented.

\-   \[ \] Daily limits work.

\-   \[ \] Campaign pause works.

\-   \[ \] Account pause works.

\-   \[ \] Global pause works.

\-   \[ \] Sending uses Gmail API.

**\## Follow-ups**

\-   \[ \] Initial email can schedule follow-up.

\-   \[ \] Follow-up timing is configurable.

\-   \[ \] Reply stops future follow-ups.

\-   \[ \] Follow-up status is visible.

**\## Analytics**

\-   \[ \] Sent count is accurate.

\-   \[ \] Reply count is accurate.

\-   \[ \] Positive reply count is accurate.

\-   \[ \] Account analytics work.

\-   \[ \] Campaign analytics work.

\-   \[ \] Rates handle zero values safely.

**\## Production**

\-   \[ \] No secrets committed.

\-   \[ \] \`.env.example\` exists.

\-   \[ \] Errors are handled.

\-   \[ \] Provider failures do not corrupt queue state.

\-   \[ \] App can deploy without a local worker.

\-   \[ \] Database migrations are reproducible.

\-   \[ \] README explains setup.

\-   \[ \] No self-hosted server is required.

**------------------------------------------------------------------------**

**\# 64. Definition of Done**

Before declaring the application complete, the CLI agent must verify:

\`\`\` text

npm run lint

npm run typecheck

npm run build

\`\`\`

and any test suite implemented for the project.

Also verify manually:

\`\`\` text

Login

Logout

Protected route

Lead import

Campaign creation

Template creation

Asset upload

Gmail OAuth

AI test

Email generation

Approval

Queue

Sending

Reply processing

Follow-up stopping

Analytics

Pause/resume

\`\`\`

No feature should be marked complete merely because its UI exists.

A feature is complete only when the frontend, backend, database state,

validation, and error handling work together.

**------------------------------------------------------------------------**

**\# 65. Important Implementation Decisions**

**\## Decision 1: JWT login instead of Supabase Auth**

V1 intentionally uses a single environment-configured dashboard

username/password.

Do not build public authentication.

**\## Decision 2: Gmail API instead of Gmail SMTP password**

Google OAuth is the primary Gmail integration.

SMTP password storage is not required.

**\## Decision 3: Multiple accounts are legitimate sending identities**

Multiple Gmail accounts are supported for operational separation and

legitimate outreach.

They must not be used to bypass provider limits.

**\## Decision 4: Queue instead of synchronous bulk sending**

All outreach is persisted before sending.

**\## Decision 5: Human approval before AI-generated initial sends**

This is the V1 safety/control layer.

**\## Decision 6: Rules before AI**

Use deterministic matching whenever possible to reduce cost, latency,

and AI errors.

**\## Decision 7: Provider abstraction**

Email and AI providers must be replaceable.

**\## Decision 8: Cloud-first**

The product must not require the user's computer to remain online.

**------------------------------------------------------------------------**

**\# 66. Final Product Flow**

The complete intended workflow is:

\`\`\` text

LOGIN

  \|

  v

DASHBOARD

  \|

  v

EMAIL AGENT

  \|

  +-------------------------------+

  \|                               \|

  v                               v

GMAIL ACCOUNTS                CAMPAIGNS

  \|                               \|

  \|                         LEAD DATABASE

  \|                               \|

  +---------------+---------------+

                  \|

                  v

             IMPORT LEADS

                  \|

                  v

             NORMALIZE

                  \|

                  v

          CLASSIFY OPPORTUNITY

                  \|

           +------+------+

           \|             \|

       RULE MATCH     AI FALLBACK

           \|             \|

           +------+------+

                  \|

                  v

        TEMPLATE + ASSET MATCH

                  \|

                  v

          AI PERSONALIZATION

                  \|

                  v

           APPROVAL QUEUE

                  \|

                  v

              APPROVED

                  \|

                  v

          OUTREACH JOB CREATED

                  \|

                  v

          EMAIL QUEUE / SCHEDULER

                  \|

                  v

            ACCOUNT ROUTER

                  \|

                  v

             GMAIL API

                  \|

                  v

               SENT

                  \|

                  v

              REACHED

                  \|

                  v

          REPLY PROCESSOR

                  \|

        +---------+----------+

        \|                    \|

     NO REPLY              REPLY

        \|                    \|

        v                    v

   FOLLOW-UP 1          CLASSIFY REPLY

        \|                    \|

        v                    v

   FOLLOW-UP 2        POSITIVE / NEGATIVE

        \|                    \|

        +---------+----------+

                  \|

                  v

              ANALYTICS

\`\`\`

**------------------------------------------------------------------------**

**\# 67. Example Multi-Account Operation**

The user may configure:

\`\`\` text

Gmail A

  -\> AI A

  -\> Daily application limit: 35

Gmail B

  -\> AI B

  -\> Daily application limit: 35

Gmail C

  -\> AI C

  -\> Daily application limit: 30

\`\`\`

Then run:

\`\`\` text

Campaign: AI/ML Job Outreach

Gmail A selected

AI A automatically selected

50 leads selected

\`\`\`

The system generates:

\`\`\` text

Lead 1 -\> AI/ML template -\> AI/ML resume

Lead 2 -\> AI/ML template -\> AI/ML resume

...

\`\`\`

After approval:

\`\`\` text

Queue

  \|

  +-- Account A

  +-- scheduled items

\`\`\`

Later:

\`\`\` text

Campaign: Python Developer Outreach

Gmail B selected

AI B automatically selected

\`\`\`

Every queued email retains the exact account IDs.

This is critical.

**------------------------------------------------------------------------**

**\# 68. Scalability Direction**

The initial implementation should comfortably model:

\`\`\` text

2--3 Gmail accounts

50--100 total emails/day

thousands of stored leads

multiple campaigns

multiple templates

multiple assets

follow-up sequences

\`\`\`

The database and queue design should not assume only 10 leads.

Do not create architecture that requires a complete rewrite when moving

beyond the initial personal deployment.

However, do not over-engineer V1 into microservices.

The correct approach is:

\`\`\` text

Modular monolith

\+

persistent database queue

\+

provider abstractions

\+

serverless-compatible processing

\`\`\`

This provides a clean path to future scaling.

**------------------------------------------------------------------------**

**\# 69. CLI Agent Operating Rules**

The coding agent implementing this specification must follow these

rules:

1\.  Read this entire document before modifying the project.

2\.  Treat this document as the source of truth.

3\.  Do not skip database design.

4\.  Do not create fake/mock functionality and call it complete.

5\.  Do not hard-code credentials.

6\.  Do not ask the owner for real credentials during implementation.

7\.  Create \`.env.example\`.

8\.  Leave actual \`.env\` values for the owner.

9\.  Keep secrets server-side.

10\. Do not use Gmail passwords.

11\. Use OAuth for Gmail.

12\. Do not implement anti-spam bypass mechanisms.

13\. Do not use account rotation to evade provider restrictions.

14\. Keep queue processing idempotent.

15\. Validate AI output.

16\. Validate imported files.

17\. Add proper loading/error/empty states.

18\. Keep the UI professional and consistent.

19\. Do not put business logic inside visual components.

20\. Document significant architecture decisions.

21\. Run lint/typecheck/build before completion.

22\. Fix TypeScript errors before declaring completion.

23\. Never silently swallow provider errors.

24\. Preserve historical activity.

25\. Make future agents easy to add.

**------------------------------------------------------------------------**

**\# 70. Required Initial Repository Deliverables**

The completed repository should contain at least:

\`\`\` text

README.md

.env.example

DECISIONS.md

package.json

next.config.\*

tsconfig.json

src/

  app/

  components/

  lib/

  types/

  utils/

supabase/

  migrations/

\`\`\`

README must explain:

\`\`\` text

Project overview

Architecture

Local development

Environment variables

Supabase setup

Google OAuth setup

Gemini setup

Deployment

Database migrations

How to connect Gmail

How to import leads

How to create a campaign

How to run outreach

\`\`\`

The README must clearly state that real credentials are supplied by the

owner through \`.env\` and are not included in source control.

**------------------------------------------------------------------------**

**\# 71. Final Objective**

The finished application should feel like a professional internal SaaS

product rather than a script.

The user should be able to:

\`\`\` text

Login

  ↓

See clean dashboard

  ↓

Open Email Agent

  ↓

See Gmail accounts

  ↓

See campaigns

  ↓

Import leads

  ↓

Automatically classify leads

  ↓

Automatically select template/resume

  ↓

Generate personalized emails

  ↓

Review/approve

  ↓

Start outreach

  ↓

Emails enter persistent queue

  ↓

Correct Gmail account sends them

  ↓

Replies are detected

  ↓

Follow-ups stop when someone replies

  ↓

Analytics update automatically

\`\`\`

The application should initially support approximately \*\*50--100

legitimate total outreach emails per day across 2--3 connected

accounts\*\*, while keeping the architecture ready for future agents and

larger workloads.

The owner will provide the real \`.env\` configuration after the

application implementation is complete.
