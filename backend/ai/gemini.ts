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
    const leadEmail = input.lead.email || "unknown";
    const leadName = input.lead.name || leadEmail.split("@")[0] || "unknown";
    const leadCompany = input.lead.company || "unknown";
    const leadRole = input.lead.role || "unknown";
    const senderName = input.sender_name || "the sender";
    const firstName = leadName.split(" ")[0] || "there";

    console.log(`[Lead] Processing ${leadName} (${leadEmail})`);

    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim().length === 0) {
      console.error('[GEMINI ERROR]: GEMINI_API_KEY is missing from environment variables!');
    }

    const engagementType = input.engagement_type || "job";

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
    // Engagement type specific instructions
    // =========================================================================
    const engagementSection = engagementType === "freelance"
      ? `\nENGAGEMENT TYPE: FREELANCE / PROJECT / CONTRACT
- This is a freelance, project-based, or contract opportunity.
- Focus on: the specific problem/deliverable they need and the relevant capability you can genuinely provide.
- Reference the job description details directly — show you understand their specific needs.
- Tone: Formal but warm, professional, humanized.
- Do NOT mention benefits, salary, or full-time employment terms.
- Mention availability, turnaround time, or working style if relevant.`
      : `\nENGAGEMENT TYPE: JOB
- This is a full-time, part-time, or remote job opportunity.
- Focus on: the strongest overlap between the job requirements and your actual experience/projects.
- Tone: Professional, concise.
- Reference specific requirements from the job description.
- Do NOT mention freelance rates, project timelines, or contract terms.`;

    // =========================================================================
    // THE MAIN PROMPT — Structured 3-step flow
    // =========================================================================
    const prompt = `You are a professional outreach email writer. Generate a highly personalized cold outreach email. Return JSON only.

You must follow this 3-step process internally before writing the email:

=== STEP 1: ANALYZE THE OPPORTUNITY ===
Read the lead information below. Extract:
- Key requirements, technologies, responsibilities
- Problems they need solved or deliverables they need
- Relevant company context

=== STEP 2: ANALYZE THE SENDER'S KNOWLEDGE ASSETS ===
Read the knowledge asset (if provided). Find the strongest genuine matches between the sender's background and this specific opportunity. Only use real evidence from the documents — never fabricate.

=== STEP 3: WRITE THE EMAIL ===
Combine the opportunity analysis (Step 1) with the relevant knowledge matches (Step 2) to write a highly specific email.

LEAD INFORMATION:
- Recipient Name: ${input.lead.name || "there"}
- Company: ${input.lead.company || "the company"}
- Role/Position: ${input.lead.role || "the position"}
- Job URL: ${input.lead.job_url || "N/A"}

SENDER IDENTITY:
- Sender Name: ${senderName}
- You are writing ON BEHALF of the sender — the sender is the candidate/applicant, NOT a recruiter.
${assetSection}
${engagementSection}
${customInstructions}
${followupSection}

SUBJECT LINE RULES:
- For JOB applications: "Application for {Role} - {SenderName}"
- For FREELANCE/project opportunities: "{Specific Value} for {Company} - {SenderName}"
- Never use recruiter phrasing. You are the CANDIDATE applying.
- Keep under 100 characters.

EMAIL RULES:
1. Body MUST be a complete, readable email — never empty.
2. Start with "Hi ${firstName}," (use recipient's first name).
3. Reference their SPECIFIC role and company — not generic.
4. If a knowledge asset is provided, weave 1-2 specific, relevant details naturally into the body. Do NOT list everything — only the strongest matches.
5. Do NOT invent experience, skills, company facts, or achievements.
6. Do NOT force personalization when there is no genuine information to reference.
7. Avoid generic phrases: "solid foundation", "passion for pushing boundaries", "excited about your innovative work", "great fit", "I believe I would be a valuable addition", "love to connect".
8. Prioritize relevance and evidence over impressive wording.
9. Keep it 80-130 words. Concise and natural.
10. End with a clear, specific call-to-action (not generic "let's chat").
11. Sign off with: "Best regards,\\n${senderName}"
12. The email should NOT sound like an AI-generated template or generic cover letter.

Return JSON:
{
  "subject": "personalized subject line (non-empty, max 100 chars)",
  "body": "complete email body with greeting, specific content, CTA, and sign-off (non-empty, 80-130 words)",
  "personalization_summary": "what specific elements were personalized and why",
  "confidence": 0.0-1.0,
  "job_analysis": "brief summary of what you extracted as key requirements from the opportunity",
  "knowledge_matches": "brief summary of what matches you found from the sender's documents (or 'No matching documents provided' if none)"
}`;

    console.log(`[Job Analysis] Extracting requirements for ${leadRole} at ${leadCompany}...`);
    console.log(`[Knowledge] Searching uploaded documents for matches...`);

    let rawResult: any;
    try {
      rawResult = await this.generateJson<any>(prompt);
    } catch (err: any) {
      console.error(`[Generation] FAILED for ${leadName}: ${err?.message || err}`);
      const fallbackSubject = engagementType === "freelance"
        ? `${leadRole} Solutions for ${leadCompany} - ${senderName}`
        : `Application for ${leadRole} - ${senderName}`;
      const fallbackBody = `Hi ${firstName},\n\nI came across the ${leadRole} ${engagementType === "freelance" ? "project" : "position"} at ${leadCompany} and wanted to reach out. I have relevant experience and would welcome the opportunity to discuss how I can contribute.\n\nBest regards,\n${senderName}`;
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

    const subject = rawResult?.subject || `Re: ${leadRole} at ${leadCompany}`;
    let body = rawResult?.body || rawResult?.content || rawResult?.email_body || rawResult?.message || "";

    if (!body || body.trim().length === 0) {
      console.warn(`[Generation] Empty body for ${leadName}, using fallback`);
      body = `Hi ${firstName},\n\nI noticed the ${leadRole} ${engagementType === "freelance" ? "project" : "opening"} at ${leadCompany} and wanted to reach out. I have relevant experience and believe I can add value.\n\nBest regards,\n${senderName}`;
    }

    // Validate body quality
    const bodyLower = body.toLowerCase();
    const hasGreeting = bodyLower.includes("hi ") || bodyLower.includes("hello ") || bodyLower.includes("dear ");
    const hasSignoff = bodyLower.includes("regard") || bodyLower.includes("sincerely") || bodyLower.includes("best");

    if (!hasGreeting || !hasSignoff) {
      console.warn(`[Generation] Warning: Email for ${leadName} missing greeting (${hasGreeting}) or signoff (${hasSignoff})`);
    }

    console.log(`[Generation] Email generated successfully for ${leadName}`);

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
