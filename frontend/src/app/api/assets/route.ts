/**
 * Dedicated Next.js API route for asset creation with file upload.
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

export async function GET(req: NextRequest) {
  const userId = await requireAuth(req);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { getSupabaseAdmin } = await import("@/lib/backend/db/supabase-admin");
    const sb = getSupabaseAdmin();

    let query = sb.from("assets").select("*").eq("user_id", userId).order("created_at", { ascending: false });

    const emailAccountId = req.nextUrl.searchParams.get("email_account_id");
    if (emailAccountId) {
      query = query.eq("email_account_id", emailAccountId);
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ success: true, assets: data || [] });
  } catch (error: any) {
    console.error("[API/assets] GET error:", error.message);
    return NextResponse.json({ error: "Failed to load assets" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const userId = await requireAuth(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { getSupabaseAdmin } = await import("@/lib/backend/db/supabase-admin");
    const { getEncryptionKey } = await import("@/lib/backend/env");
    const { encryptData } = await import("@/lib/backend/crypto/encryption");

    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const name = (formData.get("name") as string) || file?.name || "Untitled Asset";
    const type = (formData.get("type") as string) || "context";
    const description = (formData.get("description") as string) || null;
    const emailAccountId = formData.get("email_account_id") as string | null;

    const MAX_ASSET_SIZE = 25 * 1024 * 1024; // 25MB
    if (file && file.size > MAX_ASSET_SIZE) {
      return NextResponse.json({ error: "File too large. Maximum size is 25MB." }, { status: 400 });
    }

    const sb = getSupabaseAdmin();

    let storagePath: string | null = null;
    let originalFilename: string | null = null;
    let mimeType: string | null = null;
    let fileSize: number | null = null;
    let extractedText: string | null = null;

    if (file) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const fileExt = file.name.split(".").pop() || "bin";
      const storageKey = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;

      const { error: uploadError } = await sb.storage
        .from("email-assets")
        .upload(storageKey, buffer, { contentType: file.type, upsert: false });

      if (uploadError) {
        console.error("[API/assets] Upload error:", uploadError.message);
        return NextResponse.json({ error: "File upload to storage failed" }, { status: 500 });
      }

      storagePath = storageKey;
      originalFilename = file.name;
      mimeType = file.type;
      fileSize = file.size;

      // Extract text from PDF/text files for AI context
      try {
        const text = buffer.toString("utf-8");
        if (file.type === "text/plain" || file.type === "text/csv" || file.type === "application/json") {
          extractedText = text;
        } else if (file.type === "application/pdf") {
          // Basic PDF text extraction (limited but functional)
          const textMatch = text.match(/BT[\s\S]*?ET/g);
          if (textMatch) {
            extractedText = textMatch.map((m: string) => m.replace(/BT|ET|Tf|Tj|TJ|\[|\]/g, " ").trim()).join(" ").substring(0, 10000);
          }
        }
      } catch {
        // Text extraction is best-effort
      }
    }

    const assetData: any = {
      name,
      type,
      description: extractedText || description || file?.name || null,
      user_id: userId,
      storage_path: storagePath,
      original_filename: originalFilename,
      mime_type: mimeType,
      file_size: fileSize,
    };

    if (emailAccountId) {
      assetData.email_account_id = emailAccountId;
    }

    const { data, error } = await sb.from("assets").insert(assetData).select().single();
    if (error) {
      console.error("[API/assets] DB insert error:", error.message);
      throw new Error("Failed to save asset");
    }

    return NextResponse.json({ success: true, asset: data });
  } catch (error: any) {
    console.error("[API/assets] Error:", error.message);
    return NextResponse.json({ error: "Failed to process asset" }, { status: 500 });
  }
}
