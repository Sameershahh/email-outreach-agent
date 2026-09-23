export interface LeadClassificationInput {
  lead: {
    email: string;
    name?: string | null;
    company?: string | null;
    role?: string | null;
    job_url?: string | null;
    linkedin_url?: string | null;
    source?: string | null;
  };
}

export interface LeadClassification {
  opportunity_type: "job" | "freelance" | "remote_job" | "internship" | "client_prospect" | "general_outreach" | "unknown";
  category: "python" | "ai_ml" | "web_development" | "next_js" | "django" | "data" | "amazon" | "automation" | "other";
  confidence: number;
  reason: string;
}

export interface EmailGenerationInput {
  lead: {
    email?: string | null;
    name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    company?: string | null;
    role?: string | null;
    job_url?: string | null;
    location?: string | null;
    source?: string | null;
    linkedin_url?: string | null;
    company_url?: string | null;
    notes?: string | null;
    metadata?: Record<string, unknown> | null;
  };
  classification: LeadClassification;
  template: {
    subject: string;
    body: string;
  };
  asset?: {
    name: string;
    content?: string;
  };
  custom_prompt?: string;
  engagement_type?: "job" | "freelance";
  is_followup?: boolean;
  original_subject?: string;
  original_body?: string;
  followup_sequence?: number;
  sender_name?: string;
}

export interface GeneratedEmail {
  subject: string;
  body: string;
  personalization_summary: string;
  confidence: number;
  /** What the AI extracted as key requirements from the job/project */
  job_analysis?: string;
  /** What relevant matches were found from the knowledge assets */
  knowledge_matches?: string;
}

export interface ReplyClassificationInput {
  reply_content: string;
  original_subject?: string;
}

export interface ReplyClassificationResult {
  classification: "positive" | "interested" | "request_for_cv" | "request_for_call" | "follow_up_later" | "negative" | "not_relevant" | "auto_reply" | "unknown";
  confidence: number;
}

export interface AIProvider {
  classifyLead(input: LeadClassificationInput): Promise<LeadClassification>;
  generateEmail(input: EmailGenerationInput): Promise<GeneratedEmail>;
  classifyReply(input: ReplyClassificationInput): Promise<ReplyClassificationResult>;
}
