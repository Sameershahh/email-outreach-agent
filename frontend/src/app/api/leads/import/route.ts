/**
 * Dedicated Next.js API route for lead CSV/XLSX import.
 * Bypasses the Express adapter because multer middleware cannot work with mock requests.
 */
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  (() => {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("JWT_SECRET environment variable is required.");
    return secret;
  })()
);

function extractToken(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) return authHeader.slice(7);
  const cookie = req.headers.get("cookie") || "";
  const match = cookie.match(/session-token=([^;]+)/);
  return match?.[1] || null;
}

async function requireAuth(req: NextRequest): Promise<string | null> {
  const token = extractToken(req);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload.sub || null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const userId = await requireAuth(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { parseCsv, parseXlsx } = await import("@/lib/backend/leads/import");
    const { getSupabaseAdmin } = await import("@/lib/backend/db/supabase-admin");

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const confirm = formData.get("confirm") === "true";
    const campaignId = formData.get("campaign_id") as string | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "csv" && ext !== "xlsx") {
      return NextResponse.json({ error: "Only .csv and .xlsx files are supported" }, { status: 400 });
    }

    const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File too large. Maximum size is 10MB." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let result;
    if (ext === "csv") {
      result = parseCsv(buffer.toString("utf-8"));
    } else {
      result = parseXlsx(buffer);
    }

    if (!confirm || result.valid.length === 0) {
      return NextResponse.json({
        success: true,
        preview: {
          total: result.rowsDetected,
          valid: result.valid.length,
          errors: result.invalid.length + result.duplicates.length,
          sample: result.valid.slice(0, 5),
          errors_sample: result.invalid.slice(0, 5),
        },
      });
    }

    // Insert leads
    const sb = getSupabaseAdmin();
    const leadsToInsert = result.valid.map((row: any) => ({
      email: row.email,
      name: row.name,
      first_name: row.first_name,
      last_name: row.last_name,
      company: row.company,
      role: row.role,
      job_title: row.job_title || row.position || null,
      position: row.position || row.job_title || null,
      engagement_type: row.engagement_type || "job",
      domain: row.domain,
      linkedin_url: row.linkedin_url,
      company_url: row.company_url,
      job_url: row.job_url,
      location: row.location,
      source: row.source || "csv_import",
      notes: row.notes,
      user_id: userId,
      status: "new",
    }));

    const { data: inserted, error } = await sb.from("leads").insert(leadsToInsert).select();
    if (error) throw error;

    // Add to campaign if campaign_id provided
    if (campaignId && inserted && inserted.length > 0) {
      const leadIds = inserted.map((l: any) => l.id);
      const campaignLeads = leadIds.map((leadId: string) => ({
        campaign_id: campaignId,
        lead_id: leadId,
      }));
      await sb.from("campaign_leads").insert(campaignLeads);
    }

    return NextResponse.json({
      success: true,
      imported: inserted?.length || 0,
      errors: result.invalid.length + result.duplicates.length,
      errors_sample: result.invalid.slice(0, 5),
    });
  } catch (error: any) {
    console.error("[API/leads/import] Error:", error.message);
    return NextResponse.json({ error: "Failed to import leads" }, { status: 500 });
  }
}
