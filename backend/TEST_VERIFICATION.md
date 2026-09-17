# Test Verification Document

## Overview
This document describes how to verify the three production-critical fixes implemented:

1. **Fix #1: Follow-up System** - Absolute timing, failure tracking, rich UI
2. **Fix #2: Knowledge/Assets** - Text extraction, debug logging
3. **Fix #3: LLM Fallback** - Gemini primary + Groq fallback

## Prerequisites

### Environment Variables
```bash
# Required for Fix #3 (LLM Fallback)
GROQ_API_KEY=gsk_your_groq_api_key_here

# Existing required variables
GEMINI_API_KEY=your_gemini_api_key
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

### Database Schema Updates
The following columns should exist in the `followups` table:
- `failure_reason` (text, nullable)
- `subject` (text, nullable)
- `body` (text, nullable)
- `template_id` (uuid, nullable)
- `asset_id` (uuid, nullable)

If these columns don't exist, run the migration:
```sql
ALTER TABLE followups 
ADD COLUMN IF NOT EXISTS failure_reason TEXT,
ADD COLUMN IF NOT EXISTS subject TEXT,
ADD COLUMN IF NOT EXISTS body TEXT,
ADD COLUMN IF NOT EXISTS template_id UUID,
ADD COLUMN IF NOT EXISTS asset_id UUID;
```

---

## Fix #1: Follow-up System Verification

### Test 1.1: Absolute Timing
**Goal**: Verify follow-ups are scheduled at absolute days (Day 4, Day 9) from initial email sent time.

**Steps**:
1. Start the backend server
2. Create a campaign with `followup_enabled: true`, `followup_delay_days: 3`, `max_followups: 2`
3. Add a lead to the campaign
4. Process the campaign (send initial email)
5. Check the `followups` table in Supabase

**Expected Result**:
- `scheduled_at` for followup #1 = initial email `sent_at` + 4 days
- `scheduled_at` for followup #2 = initial email `sent_at` + 9 days

**Query to verify**:
```sql
SELECT 
  f.scheduled_at,
  e.sent_at as initial_email_sent_at,
  EXTRACT(DAY FROM (f.scheduled_at - e.sent_at)) as days_diff
FROM followups f
JOIN emails e ON e.lead_id = f.lead_id AND e.campaign_id = f.campaign_id
WHERE f.campaign_id = 'your_campaign_id'
ORDER BY f.sequence;
```

### Test 1.2: Failure Tracking
**Goal**: Verify failure reasons are stored when follow-ups fail.

**Steps**:
1. Create a follow-up record
2. Simulate a failure (e.g., invalid email account)
3. Check the `followups` table

**Expected Result**:
- `status` = 'failed'
- `failure_reason` contains error message

**Query to verify**:
```sql
SELECT id, status, failure_reason, updated_at 
FROM followups 
WHERE status = 'failed';
```

### Test 1.3: Reply Detection
**Goal**: Verify follow-ups are skipped when a lead replies.

**Steps**:
1. Create a scheduled follow-up
2. Add a reply record for the lead
3. Trigger follow-up processing

**Expected Result**:
- `status` = 'skipped_replied'
- `failure_reason` = 'Lead replied'

**Query to verify**:
```sql
SELECT id, status, failure_reason 
FROM followups 
WHERE status = 'skipped_replied';
```

### Test 1.4: Frontend Display
**Goal**: Verify the frontend shows rich follow-up data.

**Steps**:
1. Navigate to `/follow-up-agent`
2. Verify the table shows:
   - Lead name and email
   - Campaign name
   - Sequence number
   - Scheduled date
   - Status (with correct colors)
   - Sent at timestamp
   - Failure reason (if any)

---

## Fix #2: Knowledge/Assets Verification

### Test 2.1: Text Extraction
**Goal**: Verify text is extracted from uploaded files.

**Steps**:
1. Upload a PDF file via the assets API
2. Check the `assets` table

**Expected Result**:
- `description` field contains extracted text (not just filename)

**Query to verify**:
```sql
SELECT id, name, description, mime_type 
FROM assets 
WHERE mime_type = 'application/pdf';
```

### Test 2.2: Debug Logging
**Goal**: Verify debug logs are generated during processing.

**Steps**:
1. Enable debug logging in the backend
2. Process a campaign with assets attached
3. Check server logs

**Expected Logs**:
```
[ASSET] Extracted 1234 chars from resume.pdf
[Knowledge] Searching uploaded documents for matches...
[Knowledge] Found asset: resume.pdf
[FOLLOWUPS] Knowledge context for lead@email.com: { assetsCount: 1, hasDescriptions: true, knowledgeContextLength: 1234 }
```

---

## Fix #3: LLM Fallback Verification

### Test 3.1: Gemini Primary
**Goal**: Verify Gemini is used as primary provider.

**Steps**:
1. Set valid `GEMINI_API_KEY` in `.env`
2. Process a campaign
3. Check server logs

**Expected Log**:
```
[MODULE LOADED] backend/ai/gemini.ts loaded successfully
```

### Test 3.2: Groq Fallback
**Goal**: Verify Groq is used when Gemini fails.

**Steps**:
1. Set invalid `GEMINI_API_KEY` (e.g., "invalid_key")
2. Set valid `GROQ_API_KEY` in `.env`
3. Process a campaign
4. Check server logs

**Expected Log**:
```
[Gemini] Email generation failed (invalid GEMINI_API_KEY), falling back to Groq
[MODULE LOADED] backend/ai/groq.ts loaded successfully
```

### Test 3.3: Rate Limit Fallback
**Goal**: Verify fallback triggers on rate limits.

**Steps**:
1. Set valid `GEMINI_API_KEY`
2. Set valid `GROQ_API_KEY`
3. Send many requests to trigger Gemini rate limit
4. Check server logs

**Expected Log**:
```
[Gemini] Email generation failed (429 rate limit), falling back to Groq
```

### Test 3.4: No API Keys Error
**Goal**: Verify error when no API keys are configured.

**Steps**:
1. Remove both `GEMINI_API_KEY` and `GROQ_API_KEY` from `.env`
2. Try to process a campaign

**Expected Error**:
```
Error: No AI API keys configured. Set GEMINI_API_KEY or GROQ_API_KEY in .env to enable AI generation.
```

---

## Integration Test Script

### Manual Test Procedure
```bash
# 1. Start the backend
cd backend
npm run dev

# 2. Start the frontend
cd frontend
npm run dev

# 3. Open browser
open http://localhost:3000

# 4. Follow the manual test steps above
```

### Automated Test (Optional)
To create automated tests, you would need to:
1. Install a test framework (Jest, Vitest, etc.)
2. Mock external services (Supabase, Gemini, Groq, Gmail)
3. Write unit tests for:
   - `scheduleFollowups()` timing logic
   - `processFollowups()` status transitions
   - `extractTextFromBuffer()` text extraction
   - `getAIProvider()` fallback logic
4. Write integration tests for:
   - Full follow-up lifecycle
   - Asset upload and text extraction
   - LLM provider fallback

---

## Production Readiness Checklist

### Fix #1: Follow-up System
- [ ] Timing uses absolute days from initial email
- [ ] Failure reasons are stored
- [ ] Reply detection works (skipped_replied status)
- [ ] Processing status is set during execution
- [ ] Frontend displays rich data
- [ ] Campaign and lead data are joined in API

### Fix #2: Knowledge/Assets
- [ ] Text extraction works for PDF files
- [ ] Text extraction works for text files
- [ ] Debug logging is generated
- [ ] Asset content is passed to AI provider

### Fix #3: LLM Fallback
- [ ] Gemini is used as primary provider
- [ ] Groq fallback triggers on Gemini errors
- [ ] Fallback triggers on rate limits
- [ ] Fallback triggers on timeouts
- [ ] Error is thrown when no API keys configured
- [ ] No secrets are logged

---

## Rollback Plan

If any issues are found:

1. **Fix #1**: Revert `shared/types/database.ts` and `backend/followups/index.ts` to previous versions
2. **Fix #2**: Remove text extraction from `backend/routes/assets.ts`
3. **Fix #3**: Remove `backend/ai/groq.ts` and revert `backend/ai/index.ts` to simple Gemini-only implementation

---

## Monitoring

### Key Metrics to Monitor
- Follow-up success rate
- Follow-up failure rate (by failure_reason)
- LLM provider usage (Gemini vs Groq)
- LLM fallback frequency
- Asset upload success rate

### Log Queries
```sql
-- Follow-up success rate
SELECT 
  status,
  COUNT(*) as count,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 2) as percentage
FROM followups
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY status;

-- LLM fallback frequency (check server logs)
-- Look for: [Gemini] ... falling back to Groq
```
