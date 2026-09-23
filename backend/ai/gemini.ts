import { GoogleGenerativeAI } from "@google/generative-ai";
import type {
  AIProvider,
  LeadClassificationInput,
  LeadClassification,
  EmailGenerationInput,
  GeneratedEmail,
  ReplyClassificationInput,
  ReplyClassificationResult,
} from "./provider";

console.log('[MODULE LOADED] backend/ai/gemini.ts loaded successfully');

export class GeminiProvider implements AIProvider {
  private genAI: GoogleGenerativeAI;
  private model: string;

  constructor(apiKey: string, model: string = "gemini-3.5-flash-lite") {
    if (!apiKey || apiKey.trim().length === 0) {
      throw new Error("GEMINI_API_KEY is missing or empty. Set a valid GEMINI_API_KEY in .env to enable AI generation.");
    }
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = model;
  }

  private stripCodeFences(text: string): string {
    let cleaned = text.trim();
    cleaned = cleaned.replace(/^```(?:json|html|text|plain)?\s*\n?/i, "");
    cleaned = cleaned.replace(/\n?\s*```\s*$/i, "");
    return cleaned.trim();
  }

  private extractSubjectBodyFromText(text: string): { subject: string; body: string } | null {
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    let subject = "";
    let bodyLines: string[] = [];
    let inBody = false;

    for (const line of lines) {
      const subjectMatch = line.match(/^subject:\s*(.+)/i);
      if (subjectMatch) {
        subject = subjectMatch[1].trim().replace(/^["']|["']$/g, "");
        inBody = true;
        continue;
      }
      if (inBody) {
        const bodyMatch = line.match(/^body:\s*(.*)/i);
        if (bodyMatch) {
          bodyLines.push(bodyMatch[1].trim());
        } else {
          bodyLines.push(line);
        }
      }
    }

    if (!subject && lines.length > 0) {
      for (const line of lines) {
        if (line.length < 120 && !line.toLowerCase().startsWith("hi ") && !line.toLowerCase().startsWith("hello ")) {
          subject = line.replace(/^["']|["']$/g, "");
          break;
        }
      }
    }

    const body = bodyLines.join("\n").trim();
    if (subject || body.length > 20) {
      return { subject: subject || "Opportunity Discussion", body };
    }
    return null;
  }

  private async generateJson<T>(prompt: string): Promise<T> {
    const model = this.genAI.getGenerativeModel({
      model: this.model,
      generationConfig: { responseMimeType: "application/json" },
    });
    try {
      const result = await model.generateContent(prompt);
      const rawText = result.response.text();
      const text = this.stripCodeFences(rawText);
      return JSON.parse(text) as T;
    } catch (err: any) {
      const msg = err?.message || String(err);

      if (msg.includes("JSON") || msg.includes("Unexpected") || msg.includes("parse")) {
        try {
          const result = await model.generateContent(prompt);
          const rawText = result.response.text();
          const fallback = this.extractSubjectBodyFromText(rawText);
          if (fallback) {
            return fallback as T;
          }
        } catch (retryErr: any) {
          // Fall through to original error
        }
      }

      if (msg.includes("API key") || msg.includes("invalid") || msg.includes("403") || msg.includes("401")) {
        throw new Error(`Gemini API rejected the request (likely invalid GEMINI_API_KEY): ${msg}`);
      }
      if (msg.includes("404") || msg.includes("not found") || msg.includes("no longer available")) {
        throw new Error(`Gemini model not found or deprecated. Update GEMINI_MODEL in .env or check https://aistudio.google.com/apikey. Error: ${msg}`);
      }
      if (msg.includes("denied access") || msg.includes("not have access")) {
        throw new Error(`Gemini API access denied for this API key. Enable the Gemini API at https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com. Error: ${msg}`);
      }
      throw new Error(`Gemini API error: ${msg}`);
    }
  }

  async classifyLead(input: LeadClassificationInput): Promise<LeadClassification> {
    const prompt = `Classify this outreach lead. Return JSON only.

Lead info:
- Email: ${input.lead.email}
- Name: ${input.lead.name || "Unknown"}
- Company: ${input.lead.company || "Unknown"}
- Role: ${input.lead.role || "Unknown"}
- Job URL: ${input.lead.job_url || "None"}
- Source: ${input.lead.source || "Unknown"}

Return JSON:
{
  "opportunity_type": "job|freelance|remote_job|internship|client_prospect|general_outreach|unknown",
  "category": "python|ai_ml|web_development|next_js|django|data|amazon|automation|other",
  "confidence": 0.0-1.0,
  "reason": "brief explanation"
}

Rules:
- Use only the supplied facts
- Do not invent experience or relationships
- Be conservative with confidence
- If unsure, use "unknown" and "other"`;

    return this.generateJson<LeadClassification>(prompt);
  }

  async generateEmail(input: EmailGenerationInput): Promise<GeneratedEmail> {
    const lead = input.lead || {};
    const metadata = (lead.metadata || {}) as Record<string, unknown>;
    const leadEmail = lead.email || "unknown";
    const senderName = input.sender_name || "the sender";
    const engagementType = input.engagement_type || "job";

    console.log(`[Lead] Processing ${lead.name || leadEmail} (${leadEmail})`);

    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim().length === 0) {
      console.error('[GEMINI ERROR]: GEMINI_API_KEY is missing from environment variables!');
    }

    // =========================================================================
    // Field extraction helpers (placeholder-safe)
    // =========================================================================
    const cleanField = (v: unknown): string | null => {
      if (v === null || v === undefined) return null;
      const s = String(v).trim();
      if (!s) return null;
      const lower = s.toLowerCase();
      const knownPlaceholders = new Set([
        "-", "--", "—", "–", "n/a", "n/a.", "na", "none", "null", "undefined", "tbd",
        "to be determined", "not provided", "unknown", "ffreelance", ".", "(empty)", "empty",
      ]);
      if (knownPlaceholders.has(lower)) return null;
      if (/^(\[email\s?protected\]|n\/?a|na|none|null|tbd|to ?be ?determined|[-—–.]{1,4}|_+|either)$/i.test(lower)) return null;
      return s;
    };

    const isUrlishString = (v: string): boolean => {
      const s = v.trim().toLowerCase();
      if (/^https?:\/\//.test(s)) return true;
      if (/^www\./.test(s)) return true;
      if (s.includes("linkedin.com")) return true;
      if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/.test(s)) return true;
      return false;
    };

    const readField = (key: string): string | null => {
      const direct = (lead as Record<string, unknown>)[key];
      const directClean = cleanField(direct);
      if (directClean) return directClean;
      const normKey = key.toLowerCase().replace(/[_-\s]+/g, "");
      for (const [k, v] of Object.entries(metadata)) {
        if (k.toLowerCase().replace(/[_-\s]+/g, "") === normKey) {
          const cleaned = cleanField(v);
          if (cleaned) return cleaned;
        }
      }
      return null;
    };

    const cap = (s: string | null, max: number): string | null =>
      s && s.length > max ? `${s.slice(0, max).trim()}…` : s;

    const firstNameRaw = readField("first_name");
    const lastNameRaw = readField("last_name");
    const fullName = readField("name") || (firstNameRaw && lastNameRaw ? `${firstNameRaw} ${lastNameRaw}` : null);
    const company = cap(readField("company"), 200);
    const role = cap(readField("role"), 200);
    const jobUrl = cap(readField("job_url"), 300);
    const location = cap(readField("location"), 200);
    const source = cap(readField("source"), 200);
    const linkedinUrl = readField("linkedin_url");
    const companyUrl = readField("company_url");
    const needsRaw = cap(readField("needs"), 600);
    const notesRaw = cap(readField("notes"), 600);

    const firstName = firstNameRaw || (fullName ? fullName.split(/\s+/)[0] : null) || null;
    const firstNameUsable =
      firstName &&
      firstName.length >= 2 &&
      firstName.length <= 40 &&
      /[a-zA-ZÀ-ÿ]/.test(firstName) &&
      !/[\d@()<>{}[\]\\/;,_]/.test(firstName);
    const greeting = firstNameUsable ? `Hi ${firstName!.replace(/[.,;:—-]+$/, "")},` : "Hello,";

    console.log(`[Lead Context] company="${company || "∅"}" role="${role || "∅"}" needs="${needsRaw ? "present" : "∅"}" notes="${notesRaw ? "present" : "∅"}" location="${location || "∅"}" source="${source || "∅"}"`);

    // =========================================================================
    // Build the asset/knowledge section
    // =========================================================================
    let assetSection = "";
    if (input.asset?.content) {
      console.log(`[Knowledge] Searching uploaded documents...`);
      console.log(`[Knowledge] Found asset: ${input.asset.name}`);
      assetSection = `
KNOWLEDGE ASSET (uploaded by the sender — their resume, profile, portfolio, or service document):
Name: ${input.asset.name}
Full content:
${input.asset.content}

Use this as the SENDER'S background. Extract specific projects, skills, technologies, and achievements that genuinely match the opportunity. Do NOT invent anything not present in this document.`;
    } else {
      console.log(`[Knowledge] No uploaded documents found`);
    }

    // =========================================================================
    // Custom instructions
    // =========================================================================
    const customInstructions = input.custom_prompt && input.custom_prompt.trim().length > 0
      ? `\n\nADDITIONAL INSTRUCTIONS FROM USER:\n${input.custom_prompt}\nThese override any default behavior.`
      : "";

    // =========================================================================
    // Follow-up context
    // =========================================================================
    const followupSection = input.is_followup
      ? `\nFOLLOW-UP CONTEXT:\n- This is follow-up #${input.followup_sequence || 2}\n- Original subject: "${input.original_subject || ""}"\n- Original body preview: "${(input.original_body || "").substring(0, 300)}"`
      : "";

    // =========================================================================
    // Lead context (only includes genuinely present fields)
    // =========================================================================
    const contextLines: string[] = [];
    const pushLine = (label: string, v: string | null, check?: (s: string) => boolean) => {
      if (v && (check ? check(v) : true)) contextLines.push(`- ${label}: ${v}`);
    };
    pushLine("Recipient Name", fullName, (s) => s.length <= 160);
    pushLine("Company", company, (s) => s.length <= 200);
    pushLine("Role", role, (s) => s.length <= 200);
    pushLine("Location", location);
    pushLine("Source", source);
    pushLine("LinkedIn URL", linkedinUrl, isUrlishString);
    pushLine("Company URL", companyUrl, isUrlishString);
    pushLine("Job URL", jobUrl, isUrlishString);

    const leadInfoSection = `
LEAD INFORMATION (the fields below are the ONLY real facts you have. Anything NOT listed here is UNKNOWN — do not reference, assume, or invent it):
${contextLines.length > 0 ? contextLines.join("\n") : "- No additional context is available for this recipient."}
${needsRaw ? `\nWHAT THIS PERSON/COMPANY NEEDS (from the sender's research):\n${needsRaw}` : ""}
${notesRaw ? `\nADDITIONAL RESEARCH NOTES:\n${notesRaw}` : ""}`;

    // =========================================================================
    // Engagement type specific instructions
    // =========================================================================
    const engagementSection = engagementType === "freelance"
      ? `\nENGAGEMENT TYPE: FREELANCE / PROJECT / CONTRACT (short cold-outreach / proposal voice)
- This is a freelance, project-based, or contract opportunity.
- Voice: a concise, formal, professional proposal from a specialist — NOT a job application letter. Do NOT write "I am applying for this position". Write as a freelancer offering relevant capability for their stated need.
- Focus on the specific problem/deliverable they need and the concrete value you can provide.
- Do NOT mention salary, benefits, or full-time employment terms. Avoid generic pitching phrases such as "I can help you grow" or "I would be a great asset".`
      : `\nENGAGEMENT TYPE: JOB (candidate voice)
- This is a full-time, part-time, or remote job opportunity.
- Voice: a professional candidate contacting an HR contact/recruiter directly. Formal, concise, self-assured — NOT desperate, NOT salesy.
- If the context instead suggests a business owner/prospect being pitched (e.g., a role like "Owner" or "Manager", a need such as an AI chatbot or booking system, a Google Maps listing), use the short, formal outreach voice of a specialist offering a service — do NOT write a job-application cover letter.
- Do NOT mention freelance rates, project timelines, or contract terms.`;

    // =========================================================================
    // THE MAIN PROMPT — Structured 3-step flow
    // =========================================================================
    const prompt = `You are a professional outreach email writer. Generate a highly personalized cold outreach email. Return JSON only.

You must follow this 3-step process internally before writing the email:

=== STEP 1: ANALYZE THE RECIPIENT & OPPORTUNITY ===
Read the lead information below. Extract:
- What this specific person/company actually needs or is hiring for (their needs, a stated problem, a technology they mentioned)
- Relevant company and role context
- Note carefully what is NOT listed — those gaps are unknown and must never be guessed.

=== STEP 2: ANALYZE THE SENDER'S KNOWLEDGE ASSETS ===
Read the knowledge asset (if provided). Find the strongest genuine matches between the sender's background and this specific opportunity. Only use real evidence from the documents — never fabricate.

=== STEP 3: WRITE THE EMAIL ===
Combine the recipient analysis (Step 1) with the genuine knowledge matches (Step 2) to write a specific, human-sounding email.
${leadInfoSection}

SENDER IDENTITY:
- Sender Name: ${senderName}
- You are writing ON BEHALF of the sender — the sender is the candidate applicant or freelancer reaching out directly, NOT a recruiter.
${assetSection}
${engagementSection}
${customInstructions}
${followupSection}

SUBJECT LINE RULES:
- JOB: "Application for {Role} - {SenderName}"
- FREELANCE/project: "{Specific Value} for {Company} - {SenderName}"
- If it is clearly a business prospect (not a job posting): "{Specific value you offer} for {Company}"
- Under 100 characters. No ALL-CAPS, no punctuation gimmicks, no clickbait.

BANNED PHRASING (NEVER use these):
- "I hope this email finds you well", "I hope this finds you well", "I hope you are doing well"
- "I'd love to", "I would love to", "I am excited", "I'm excited", "thrilled"
- "cutting-edge", "state-of-the-art", "best-in-class", "game-changer", "leverage", "dive into", "seamless"
- "in today's fast-paced world", "I believe I would be a valuable addition", "great fit", "perfect fit"
- "circle back", "touch base", "passionate about", "let's connect"
- No exclamation marks. No emoji. No ALL-CAPS words. No buzzword stacking.

EMAIL RULES:
1. Body MUST be a complete, readable email — never empty.
2. Start the body with exactly: "${greeting}"
   - Use this greeting verbatim. Do not replace or "improve" it. (A neutral "Hello," was chosen on purpose when the recipient's name is missing or unusable — keep it.)
3. After the greeting, open with a specific, varied first sentence. Do NOT default to "I noticed..." or "I came across..." every time. Vary the opener across leads — sometimes start with their stated need, sometimes a concrete capability relevant to their role, sometimes a pointed observation from the context — whichever reads most genuine for THIS lead.
4. If "WHAT THIS PERSON/COMPANY NEEDS" is present, make it the PRIMARY hook: pick the 1-2 most specific, genuine signals (a technology, a role they're hiring for, an obvious gap) and reference them in your own words. Never paste the field verbatim and never enumerate the whole list.
5. If only "ADDITIONAL RESEARCH NOTES" exists, use a note only when it is a genuine, natural personalization hook. Ignore logistical/application-method notes (e.g., "send CV to", "apply via", "comment Interested", contact numbers listed as action steps). Do not copy them into the email.
6. If Needs and notes are BOTH absent, fall back to a formal, sincere email based only on Company and Role — general but not vague. Never invent specifics.
7. If a knowledge asset is provided, weave 1-2 specific, relevant details naturally into the body. Do NOT list everything — only the strongest genuine matches.
8. Do NOT invent experience, skills, technologies, projects, company facts, or achievements not present in the asset or context. If you have no genuine evidence, favor a modest, honest sentence over an impressive-sounding invented one.
9. Tone: formal, concise, professional, human. Shorter sentences preferred. No fluff, no generic praise of the company, no filler.
10. Keep the body 80-130 words (not counting greeting and sign-off).
11. End with one clear, specific, low-pressure CTA (e.g., a request for a brief call or a request to share a portfolio/relevant sample) — never a generic "let's chat".
12. Sign off with exactly:
"Best regards,
${senderName}"
13. The final email must read like a real professional wrote it — not like an AI-generated template. Vary sentence structure and sentence lengths.

Return JSON:
{
  "subject": "personalized subject line (non-empty, max 100 chars)",
  "body": "complete email body with greeting, specific content, CTA, and sign-off (non-empty, 80-130 words)",
  "personalization_summary": "what specific elements were personalized and why",
  "confidence": 0.0-1.0,
  "job_analysis": "brief summary of what you extracted as key requirements from the opportunity",
  "knowledge_matches": "brief summary of what matches you found from the sender's documents (or 'No matching documents provided' if none)"
}`;

    console.log(`[Job Analysis] Extracting requirements for ${role || leadEmail} at ${company || "unknown company"}...`);
    console.log(`[Knowledge] Searching uploaded documents for matches...`);

    let rawResult: any;
    try {
      rawResult = await this.generateJson<any>(prompt);
    } catch (err: any) {
      console.error(`[Generation] FAILED for ${fullName || leadEmail}: ${err?.message || err}`);
      const fallbackSubject = engagementType === "freelance"
        ? `${role || "Freelance"} Solutions for ${company || "your company"} - ${senderName}`
        : `Application for ${role || "the role"} - ${senderName}`;
      const fallbackBody = `${greeting}\n\nI found the ${role || "role"} at ${company || "your company"} and wanted to reach out. I have relevant experience and would welcome a brief conversation about how I can contribute.\n\nBest regards,\n${senderName}`;
      return { subject: fallbackSubject, body: fallbackBody, personalization_summary: "Fallback used due to API error", confidence: 0.3 } as GeneratedEmail;
    }

    // Log the structured analysis
    if (rawResult.job_analysis) {
      console.log(`[Job Analysis] Found: ${rawResult.job_analysis}`);
    }
    if (rawResult.knowledge_matches) {
      console.log(`[Knowledge] Found: ${rawResult.knowledge_matches}`);
    }
    if (rawResult.confidence) {
      console.log(`[Match] Relevance score: ${Math.round(rawResult.confidence * 100)}%`);
    }
    console.log(`[Generation] Creating personalized email...`);

    const subject = rawResult?.subject || `Re: ${role || "opportunity"} at ${company || "the company"}`;
    let body = rawResult?.body || rawResult?.content || rawResult?.email_body || rawResult?.message || "";

    if (!body || body.trim().length === 0) {
      console.warn(`[Generation] Empty body for ${fullName || leadEmail}, using fallback`);
      body = `${greeting}\n\nI found the ${role || "role"} at ${company || "your company"} and wanted to reach out. I have relevant experience and would welcome a brief conversation about how I can contribute.\n\nBest regards,\n${senderName}`;
    }

    // Validate body quality
    const bodyLower = body.toLowerCase();
    const hasGreeting = bodyLower.includes("hi ") || bodyLower.includes("hello") || bodyLower.includes("dear ");
    const hasSignoff = bodyLower.includes("regard") || bodyLower.includes("sincerely") || bodyLower.includes("best");

    if (!hasGreeting || !hasSignoff) {
      console.warn(`[Generation] Warning: Email for ${fullName || leadEmail} missing greeting (${hasGreeting}) or signoff (${hasSignoff})`);
    }

    console.log(`[Generation] Email generated successfully for ${fullName || leadEmail}`);

    return {
      subject,
      body,
      personalization_summary: rawResult?.personalization_summary || "Personalized based on role and company",
      confidence: rawResult?.confidence || 0.5,
      job_analysis: rawResult?.job_analysis,
      knowledge_matches: rawResult?.knowledge_matches,
    } as GeneratedEmail;
  }

  async classifyReply(input: ReplyClassificationInput): Promise<ReplyClassificationResult> {
    const prompt = `Classify this email reply. Return JSON only.

Reply content:
${input.reply_content}

${input.original_subject ? `Original subject: ${input.original_subject}` : ""}

Return JSON:
{
  "classification": "positive|interested|request_for_cv|request_for_call|follow_up_later|negative|not_relevant|auto_reply|unknown",
  "confidence": 0.0-1.0
}

Classifications:
- positive: Expressing interest or agreement
- interested: Showing interest but not committing
- request_for_cv: Asking for resume/CV
- request_for_call: Asking for a call/meeting
- follow_up_later: Wants to revisit later
- negative: Declining or not interested
- not_relevant: Unrelated to outreach
- auto_reply: Out of office or automated
- unknown: Cannot determine`;

    return this.generateJson<ReplyClassificationResult>(prompt);
  }
}
