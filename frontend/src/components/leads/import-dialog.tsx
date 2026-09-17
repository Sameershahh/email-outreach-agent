"use client";

import { useState, useRef } from "react";
import { Upload, FileText, X, AlertCircle, CheckCircle } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface ImportPreview {
  rowsDetected: number;
  valid: Record<string, unknown>[];
  invalid: { row: number; email: string; reason: string }[];
  duplicates: { row: number; email: string }[];
}

export function ImportDialog({ open, onClose, onImport }: {
  open: boolean;
  onClose: () => void;
  onImport: (leads: Record<string, unknown>[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);

  if (!open) return null;

  async function handleUpload() {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiFetch("/api/leads/import", {
        method: "POST",
        headers: {},
        body: formData,
      });
      const data = await res.json();
      if (data.success) {
        setPreview(data.preview);
      } else {
        setError(data.error || "Failed to parse file");
      }
    } catch {
      setError("Upload failed");
    } finally {
      setLoading(false);
    }
  }

  function handleConfirm() {
    if (preview) {
      onImport(preview.valid);
      handleClose();
    }
  }

  function handleClose() {
    setPreview(null);
    setFile(null);
    setError("");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-[#111827] border border-slate-700 rounded-xl w-full max-w-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Import Leads</h2>
          <button onClick={handleClose} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        {!preview ? (
          <>
            <div
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-slate-600 rounded-lg p-8 text-center cursor-pointer hover:border-blue-500/50 transition-colors"
            >
              <Upload className="w-8 h-8 text-slate-500 mx-auto mb-3" />
              <p className="text-sm text-slate-400">
                {file ? file.name : "Click to upload CSV or XLSX"}
              </p>
            </div>
            <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)} />
            {error && (
              <div className="flex items-center gap-2 text-red-400 text-sm">
                <AlertCircle className="w-4 h-4" />{error}
              </div>
            )}
            <button onClick={handleUpload} disabled={!file || loading}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white rounded-lg text-sm font-medium">
              {loading ? "Processing..." : "Preview Import"}
            </button>
          </>
        ) : (
          <>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-slate-300">
                <FileText className="w-4 h-4" /> Rows detected: {preview.rowsDetected}
              </div>
              <div className="flex items-center gap-2 text-green-400">
                <CheckCircle className="w-4 h-4" /> Valid: {preview.valid.length}
              </div>
              {preview.invalid.length > 0 && (
                <div className="flex items-center gap-2 text-red-400">
                  <AlertCircle className="w-4 h-4" /> Invalid: {preview.invalid.length}
                </div>
              )}
              {preview.duplicates.length > 0 && (
                <div className="flex items-center gap-2 text-yellow-400">
                  <AlertCircle className="w-4 h-4" /> Duplicates: {preview.duplicates.length}
                </div>
              )}
            </div>
            <div className="flex gap-3">
              <button onClick={() => setPreview(null)}
                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
                Back
              </button>
              <button onClick={handleConfirm} disabled={preview.valid.length === 0}
                className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white rounded-lg text-sm font-medium">
                Import {preview.valid.length} Leads
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
