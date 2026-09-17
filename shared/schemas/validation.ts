import { z } from "zod";

export const LeadImportSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  company: z.string().optional(),
  company_name: z.string().optional(),
  role: z.string().optional(),
  job_title: z.string().optional(),
  domain: z.string().optional(),
  linkedin_url: z.string().url().optional().or(z.literal("")),
  company_url: z.string().url().optional().or(z.literal("")),
  job_url: z.string().url().optional().or(z.literal("")),
  location: z.string().optional(),
  source: z.string().optional(),
  notes: z.string().optional(),
});

export type LeadImportInput = z.infer<typeof LeadImportSchema>;

export const TemplateSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  subject_template: z.string().min(1),
  body_template: z.string().min(1),
  tags: z.array(z.string()).optional(),
});

export const CampaignSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  daily_limit: z.number().int().min(1).max(200).optional(),
  default_template_id: z.string().uuid().optional(),
  default_asset_id: z.string().uuid().optional(),
  followup_enabled: z.boolean().optional(),
  timezone: z.string().optional(),
});

export const LoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export const AiAccountSchema = z.object({
  name: z.string().min(1),
  provider: z.enum(["gemini", "openai", "anthropic"]),
  model: z.string().min(1),
  api_key: z.string().min(1),
});
