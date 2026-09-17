import { Router, Request, Response } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth";
import { handleDbError } from "./_helpers";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "application/pdf",
      "image/png", "image/jpeg", "image/gif", "image/webp",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "text/plain", "text/csv",
    ];
    if (allowed.includes(file.mimetype) || file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} is not supported`));
    }
  },
});

const router = Router();

// Auto-create storage bucket on first use
let bucketChecked = false;
async function ensureStorageBucket() {
  if (bucketChecked) return;
  bucketChecked = true;
  try {
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const sb = getSupabaseAdmin();
    const { data: buckets } = await sb.storage.listBuckets();
    if (!buckets?.find((b: { name: string }) => b.name === "email-assets")) {
      const { error } = await sb.storage.createBucket("email-assets", { public: false });
      if (error && !error.message?.includes("already exists")) {
        console.warn("Storage bucket creation failed:", error.message);
      } else {
        console.log("Storage bucket 'email-assets' created");
      }
    }
  } catch {
    // Supabase not configured — skip
  }
}

// Run bucket check on module load
ensureStorageBucket();

router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getAssets } = await import("../db");
    const userId = (req as any).userId;
    const emailAccountId = req.query.email_account_id as string | undefined;
    if (!emailAccountId) {
      res.json({ success: true, assets: [] });
      return;
    }
    const assets = await getAssets(userId, emailAccountId);
    res.json({ success: true, assets });
  } catch (error) {
    handleDbError(error, res, "Get assets");
  }
});

router.get("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getAssetById } = await import("../db");
    const asset = await getAssetById(req.params.id as string);
    if (!asset) {
      res.status(404).json({ error: "Asset not found" });
      return;
    }
    res.json({ success: true, asset });
  } catch (error) {
    handleDbError(error, res, "Get asset");
  }
});

// POST with optional file upload (multipart/form-data)
router.post("/", requireAuth, upload.single("file"), async (req: Request, res: Response) => {
  try {
    const { createAsset } = await import("../db");
    const { getSupabaseAdmin } = await import("../db/supabase-admin");
    const userId = (req as any).userId;
    const file = req.file;

    const assetType = (req.body.type as string) || "context";
    const name = (req.body.name as string) || file?.originalname || "Untitled Asset";
    let content = (req.body.content as string) || (req.body.description as string) || file?.originalname || null;
    const tags = req.body.tags ? (() => { try { return JSON.parse(req.body.tags as string); } catch { return []; } })() : [];
    const active = req.body.active !== "false";

    let storagePath = `assets/${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    let originalFilename: string | null = null;
    let mimeType: string | null = null;
    let fileSize: number | null = null;

    if (file) {
      try {
        const sb = getSupabaseAdmin();
        const fileExt = file.originalname.split(".").pop() || "bin";
        const storageKey = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;

        const { error: uploadError } = await sb.storage
          .from("email-assets")
          .upload(storageKey, file.buffer, {
            contentType: file.mimetype,
            upsert: false,
          });

        if (uploadError) {
          console.error("[ASSET UPLOAD ERROR]: Supabase storage upload failed:", uploadError.message);
          console.error("[ASSET UPLOAD ERROR]: File:", file.originalname, "Size:", file.size, "Mime:", file.mimetype);
          return res.status(500).json({ error: `File upload to storage failed: ${uploadError.message}` });
        }
        storagePath = storageKey;
      } catch (storageErr: any) {
        console.error("[ASSET UPLOAD ERROR]: Storage service error:", storageErr?.message || storageErr);
        return res.status(500).json({ error: `Storage service error: ${storageErr?.message || storageErr}` });
      }

      originalFilename = file.originalname;
      mimeType = file.mimetype;
      fileSize = file.size;

      // Extract text content from file for AI context
      if (!content || content === file.originalname) {
        const extractedText = extractTextFromBuffer(file.buffer, file.mimetype);
        if (extractedText) {
          content = extractedText;
          console.log(`[ASSET] Extracted ${extractedText.length} chars from ${file.originalname}`);
        }
      }
    } else if (req.body.storage_path) {
      storagePath = req.body.storage_path;
    }

    const fullFields = {
      name,
      type: assetType,
      storage_path: storagePath,
      description: content,
      original_filename: originalFilename,
      mime_type: mimeType,
      file_size: fileSize,
      tags,
      active,
      email_account_id: req.body.email_account_id || null,
    };

    let asset;
    try {
      asset = await createAsset(userId, fullFields);
    } catch (insertErr: any) {
      const isColErr = insertErr?.code === "42703" || insertErr?.message?.includes("column") || insertErr?.code === "PGRST204";
      if (isColErr) {
        console.warn("Assets table missing new columns, retrying with core fields only");
        const { email_account_id: _ea, ...coreFields } = fullFields;
        asset = await createAsset(userId, {
          name: coreFields.name,
          type: coreFields.type,
          storage_path: coreFields.storage_path,
          description: coreFields.description,
          tags: coreFields.tags,
          active: coreFields.active,
        });
      } else {
        throw insertErr;
      }
    }

    res.status(201).json({ success: true, asset });
  } catch (error: any) {
    if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
      res.status(503).json({ error: "Storage not configured. Please set up Supabase credentials." });
      return;
    }
    if (error?.code === "23505") {
      res.status(409).json({ error: "An asset with this name already exists." });
      return;
    }
    console.error("Create asset error:", error?.message || error);
    res.status(500).json({ error: error?.message || "Failed to create asset." });
  }
});

// Helper function to extract text content from file buffers
function extractTextFromBuffer(buffer: Buffer, mimeType: string): string | null {
  try {
    if (mimeType === "text/plain" || mimeType === "text/csv") {
      return buffer.toString("utf-8").substring(0, 50000); // Limit to 50KB
    }
    
    if (mimeType === "application/pdf") {
      // Basic PDF text extraction (simplified - production should use pdf-parse)
      const text = buffer.toString("utf-8");
      // Extract readable text between stream markers
      const matches = text.match(/BT[\s\S]*?ET/g);
      if (matches) {
        return matches
          .map(m => m.replace(/BT[\s\S]*?ET/g, "").trim())
          .filter(t => t.length > 0)
          .join("\n")
          .substring(0, 50000);
      }
      return null;
    }
    
    if (mimeType.includes("word") || mimeType.includes("document")) {
      // Basic DOCX extraction (simplified - production should use mammoth)
      const text = buffer.toString("utf-8");
      // Extract text content from XML
      const matches = text.match(/<w:t[^>]*>([^<]+)<\/w:t>/g);
      if (matches) {
        return matches
          .map(m => m.replace(/<[^>]+>/g, ""))
          .join(" ")
          .substring(0, 50000);
      }
      return null;
    }
    
    return null;
  } catch {
    return null;
  }
}

// GET /:id/download — serves the file from Supabase Storage
router.get("/:id/download", requireAuth, async (req: Request, res: Response) => {
  try {
    const { getAssetById } = await import("../db");
    const { getSupabaseAdmin } = await import("../db/supabase-admin");

    const asset = await getAssetById(req.params.id as string);
    if (!asset) {
      res.status(404).json({ error: "Asset not found" });
      return;
    }

    if (!asset.original_filename) {
      res.status(400).json({ error: "Asset has no downloadable file" });
      return;
    }

    let sb;
    try {
      sb = getSupabaseAdmin();
    } catch {
      res.status(503).json({ error: "Storage not configured." });
      return;
    }

    const { data, error } = await sb.storage
      .from("email-assets")
      .download(asset.storage_path);

    if (error || !data) {
      res.status(404).json({ error: "File not found in storage" });
      return;
    }

    res.setHeader("Content-Type", asset.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${asset.original_filename}"`);

    const buffer = Buffer.from(await data.arrayBuffer());
    res.send(buffer);
  } catch (error: any) {
    console.error("Download asset error:", error?.message || error);
    res.status(500).json({ error: error?.message || "Failed to download asset." });
  }
});

router.patch("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { updateAsset } = await import("../db");
    const { id, ...updates } = req.body;
    const assetId = req.params.id as string;
    let asset;
    try {
      asset = await updateAsset(assetId, updates);
    } catch (updateErr: any) {
      const isColErr = updateErr?.code === "42703" || updateErr?.message?.includes("column") || updateErr?.code === "PGRST204";
      if (isColErr && (updates.original_filename || updates.mime_type || updates.file_size)) {
        console.warn("Assets table missing new columns, retrying update with core fields only");
        const { original_filename, mime_type, file_size, ...coreFields } = updates;
        asset = await updateAsset(assetId, coreFields);
      } else {
        throw updateErr;
      }
    }
    res.json({ success: true, asset });
  } catch (error: any) {
    if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
      res.status(503).json({ error: "Database not configured." });
      return;
    }
    console.error("Update asset error:", error?.message || error);
    res.status(500).json({ error: error?.message || "Failed to update asset." });
  }
});

router.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const { deleteAsset } = await import("../db");
    await deleteAsset(req.params.id as string);
    res.json({ success: true });
  } catch (error: any) {
    if (error?.message?.includes("SUPABASE_NOT_CONFIGURED")) {
      res.status(503).json({ error: "Database not configured." });
      return;
    }
    console.error("Delete asset error:", error?.message || error);
    res.status(500).json({ error: error?.message || "Failed to delete asset." });
  }
});

export default router;
