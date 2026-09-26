"use client";

import { useState, useEffect, useCallback } from "react";
import { FileText, Plus, Trash2, CheckCircle, AlertCircle } from "lucide-react";
import { apiFetch, apiBase } from "@/lib/api";
import { TableSkeleton } from "@/components/ui/Skeleton";

interface Asset {
  id: string;
  name: string;
  type: string;
  description: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size: number | null;
  tags: string[];
  active: boolean;
  created_at: string;
}

interface Props {
  accountId: string;
}

const renderSafeValue = (val: unknown): string => {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if (Array.isArray(val)) return val.map(renderSafeValue).join(", ");
    const obj = val as Record<string, unknown>;
    return (obj.name as string) || (obj.title as string) || (obj.email as string) || JSON.stringify(val);
  }
  return String(val);
};

export default function AssetsTab({ accountId }: Props) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [assetType, setAssetType] = useState("context");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);

  const fetchAssets = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/assets?email_account_id=${accountId}`);
      const data = await res.json();
      setAssets(Array.isArray(data.assets) ? data.assets : Array.isArray(data) ? data : []);
    } catch {
      setAssets([]);
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    if (selected && !name.trim()) {
      const baseName = selected.name.replace(/\.[^.]+$/, "");
      setName(baseName);
    }
  };

  const handleSave = async () => {
    const assetName = name.trim() || file?.name || "Untitled Asset";
    setSaving(true);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("name", assetName);
      formData.append("type", assetType);
      formData.append("description", description.trim() || "");
      formData.append("email_account_id", accountId);

      if (file) {
        formData.append("file", file);
      }

      // Use fetch directly for FormData — apiFetch injects Content-Type: application/json
      // which breaks multipart/form-data parsing on the backend.
      const token = localStorage.getItem("token") || localStorage.getItem("session-token");
      const res = await fetch(`${apiBase}/api/assets`, {
        method: "POST",
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: `Request failed with status ${res.status}` }));
        setResult({ success: false, message: errData.error || `Request failed (${res.status})` });
        return;
      }

      const data = await res.json();
      if (data.asset) {
        await fetchAssets();
        setName("");
        setAssetType("context");
        setDescription("");
        setFile(null);
        setShowForm(false);
        setResult({ success: true, message: "Asset created" });
      } else {
        setResult({ success: false, message: data.error || "Failed to create asset" });
      }
    } catch (err: any) {
      setResult({ success: false, message: err.message || "Failed to create asset" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch(`/api/assets/${id}`, { method: "DELETE" });
      if (res.ok) {
        setAssets((prev) => prev.filter((a) => a.id !== id));
      } else {
        setResult({ success: false, message: "Failed to delete asset" });
      }
    } catch {
      setResult({ success: false, message: "Failed to delete asset" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-slate-300">Context Documents</h4>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-medium transition"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Asset
        </button>
      </div>

      {result && (
        <div
          className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
            result.success ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
          }`}
        >
          {result.success ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {result.message}
        </div>
      )}

      {showForm && (
        <div className="glass rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 mb-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Asset name (e.g., Product Guidelines)"
              className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
            />
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
            >
              <option value="context">Context / Summary</option>
              <option value="collateral">Sales Collateral</option>
              <option value="prompt">AI Prompt Template</option>
            </select>
          </div>

          <div className="mb-3">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description or content for AI context..."
              rows={3}
              className="w-full px-3 py-2 bg-white/[0.03] border border-white/10 rounded-xl text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40 resize-none"
            />
          </div>

          {file ? (
            <div className="mb-3 p-3 bg-slate-700/50 rounded-lg">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <div>
                  <p className="text-sm text-slate-400 truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {Math.round(file.size / 1024)} KB
                  </p>
                </div>
              </div>
              <button
                onClick={() => setFile(null)}
                className="ml-auto text-sm text-red-400 hover:text-red-300 transition"
              >
                Remove
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 my-2">
              <label className="cursor-pointer px-3 py-1.5 bg-white/[0.05] hover:bg-white/10 text-slate-200 text-xs font-medium rounded-lg border border-white/10 transition-colors">
                Choose File
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>
              <span className="text-xs text-slate-400">
                No file selected. Supported: PDFs, images (max 25MB)
              </span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white rounded-lg text-sm font-medium transition"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-sm font-medium transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

{loading ? (
          <TableSkeleton rows={3} cols={2} />
        ) : assets.length === 0 ? (
        <div className="text-center py-8 text-slate-500 text-sm">
          <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
          No assets yet. Add context documents for AI email generation.
        </div>
      ) : (
        <div className="space-y-2">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="flex items-center justify-between p-3 glass rounded-xl"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm text-white font-medium truncate">{renderSafeValue(asset.name)}</p>
                  {asset.original_filename ? (
                    <p className="text-xs text-slate-400 truncate">
                      {renderSafeValue(asset.original_filename)}
                    </p>
                  ) : null}
                  {asset.description ? (
                    <p className="text-xs text-slate-400 truncate">
                      {renderSafeValue(asset.description)}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                    asset.active ? "bg-green-500/10 text-green-400" : "bg-slate-700 text-slate-400"
                  }`}
                >
                  {asset.active ? "Active" : "Inactive"}
                </span>
                {asset.original_filename && (
                  <a
                    href={`/api/assets/${asset.id}/download`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-1.5 py-0.5 rounded text-xs font-medium text-blue-400 hover:text-blue-300 transition"
                  >
                    Download
                  </a>
                )}
                {(!asset.original_filename || asset.type === "context") && (
                  <button
                    onClick={() => handleDelete(asset.id)}
                    className="p-1 text-slate-500 hover:text-red-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}