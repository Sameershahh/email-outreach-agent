import Papa from "papaparse";
import * as XLSX from "xlsx";
import { z } from "zod";

const LeadImportRowSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  company: z.string().optional(),
  company_name: z.string().optional(),
  role: z.string().optional(),
  job_title: z.string().optional(),
  engagement_type: z.string().optional(),
  domain: z.string().optional(),
  linkedin_url: z.string().url().optional().or(z.literal("")),
  company_url: z.string().url().optional().or(z.literal("")),
  job_url: z.string().url().optional().or(z.literal("")),
  location: z.string().optional(),
  source: z.string().optional(),
  notes: z.string().optional(),
});

type LeadImportRow = z.infer<typeof LeadImportRowSchema>;

export interface ParsedLead {
  email: string;
  name: string | null;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  role: string | null;
  job_title: string | null;
  position: string | null;
  engagement_type: "job" | "freelance";
  domain: string | null;
  linkedin_url: string | null;
  company_url: string | null;
  job_url: string | null;
  location: string | null;
  source: string | null;
  metadata: Record<string, unknown>;
}

export interface ImportResult {
  rowsDetected: number;
  valid: ParsedLead[];
  invalid: { row: number; email: string; reason: string }[];
  duplicates: { row: number; email: string }[];
}

const COLUMN_MAP: Record<string, keyof LeadImportRow> = {
  email: "email",
  e_mail: "email",
  "e-mail": "email",
  email_address: "email",
  name: "name",
  full_name: "name",
  fullname: "name",
  first_name: "first_name",
  firstname: "first_name",
  last_name: "last_name",
  lastname: "last_name",
  company: "company",
  company_name: "company",
  companyname: "company",
  organization: "company",
  role: "role",
  job_title: "job_title",
  jobtitle: "job_title",
  title: "job_title",
  position: "job_title",
  domain: "domain",
  linkedin_url: "linkedin_url",
  linkedin: "linkedin_url",
  linkedin_profile: "linkedin_url",
  company_url: "company_url",
  company_website: "company_url",
  job_url: "job_url",
  job_link: "job_url",
  posting_url: "job_url",
  location: "location",
  city: "location",
  region: "location",
  source: "source",
  engagement_type: "engagement_type",
  type: "engagement_type",
  job_type: "engagement_type",
  lead_type: "engagement_type",
  notes: "notes",
  comments: "notes",
};

function normalizeColumns(headers: string[]): { original: string; mapped: string }[] {
  return (headers || []).map((h) => {
    const normalized = h.toLowerCase().trim().replace(/[\s-]+/g, "_");
    return { original: h, mapped: COLUMN_MAP[normalized] || normalized };
  });
}

function normalizeRow(
  raw: Record<string, unknown>,
  columnMap: { original: string; mapped: string }[]
): LeadImportRow {
  const normalized: Record<string, string> = {};
  for (const col of columnMap) {
    const val = raw[col.original];
    if (val !== undefined && val !== null) {
      normalized[col.mapped] = String(val).trim();
    }
  }

  if (normalized.first_name && normalized.last_name && !normalized.name) {
    normalized.name = `${normalized.first_name} ${normalized.last_name}`;
  } else if (normalized.name && !normalized.first_name) {
    const parts = normalized.name.split(" ");
    normalized.first_name = parts[0] || "";
    normalized.last_name = parts.slice(1).join(" ") || "";
  }

  if (normalized.company_name && !normalized.company) {
    normalized.company = normalized.company_name;
  }
  if (normalized.job_title && !normalized.role) {
    normalized.role = normalized.job_title;
  }

  return normalized as unknown as LeadImportRow;
}

function validateEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email.toLowerCase());
}

function normalizeEngagementType(val: string | undefined): "job" | "freelance" {
  if (!val) return "job";
  const normalized = val.toLowerCase().trim();
  if (["freelance", "contract", "project", "gig", "freelancer", "contractor"].includes(normalized)) {
    return "freelance";
  }
  return "job";
}

export function parseCsv(content: string): ImportResult {
  const parsed = Papa.parse(content, { header: true, skipEmptyLines: true, transformHeader: (h: string) => h.trim() });
  const headers = parsed.meta.fields || [];
  const columnMap = normalizeColumns(headers);

  const result: ImportResult = {
    rowsDetected: parsed.data.length,
    valid: [],
    invalid: [],
    duplicates: [],
  };

  const seenEmails = new Set<string>();

  for (let i = 0; i < parsed.data.length; i++) {
    const raw = parsed.data[i] as Record<string, string>;
    const row = normalizeRow(raw, columnMap);
    const email = (row.email || "").toLowerCase().trim();

    if (!email || !validateEmail(email)) {
      result.invalid.push({ row: i + 1, email: email || "(empty)", reason: "Invalid or missing email" });
      continue;
    }

    row.email = email;

    if (seenEmails.has(email)) {
      result.duplicates.push({ row: i + 1, email });
      continue;
    }
    seenEmails.add(email);

    const metadata: Record<string, unknown> = {};
    for (const key of Object.keys(raw)) {
      const normalizedKey = key.toLowerCase().trim().replace(/[\s-]+/g, "_");
      if (!COLUMN_MAP[normalizedKey] && normalizedKey !== "email" && raw[key]) {
        metadata[normalizedKey] = raw[key];
      }
    }

    result.valid.push({
      email,
      name: row.name || null,
      first_name: row.first_name || null,
      last_name: row.last_name || null,
      company: row.company || null,
      role: row.role || null,
      job_title: row.job_title || null,
      position: row.job_title || null,
      engagement_type: normalizeEngagementType(row.engagement_type),
      domain: row.domain || null,
      linkedin_url: row.linkedin_url || null,
      company_url: row.company_url || null,
      job_url: row.job_url || null,
      location: row.location || null,
      source: row.source || null,
      metadata,
    });
  }

  return result;
}

export function parseXlsx(buffer: Buffer): ImportResult {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { rowsDetected: 0, valid: [], invalid: [], duplicates: [] };
  }
  const sheet = workbook.Sheets[sheetName];
  const csvContent = XLSX.utils.sheet_to_csv(sheet);
  return parseCsv(csvContent);
}
