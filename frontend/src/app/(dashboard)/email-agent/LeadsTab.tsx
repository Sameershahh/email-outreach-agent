"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { Upload, FileSpreadsheet, CheckCircle, AlertCircle, Trash2, Search, Filter, Calendar } from "lucide-react";
import { apiFetch, apiBase } from "@/lib/api";

interface Lead {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  role: string | null;
  source: string | null;
  status: string;
  created_at: string;
}

interface Props {
  accountId: string;
  onClose?: () => void;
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

export default function LeadsTab({ accountId }: Props) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [preview, setPreview] = useState<Record<string, string>[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ success: boolean; message: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Filter state
  const [filterRole, setFilterRole] = useState("");
  const [filterJobType, setFilterJobType] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const fetchLeads = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/leads?limit=500`);
      const data = await res.json();
      setLeads(Array.isArray(data.leads) ? data.leads : Array.isArray(data) ? data : []);
    } catch {
      setLeads([]);
    }
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const filteredLeads = leads.filter((lead) => {
    if (filterRole) {
      const role = (lead.role || "").toLowerCase();
      if (!role.includes(filterRole.toLowerCase())) return false;
    }
    if (filterJobType) {
      const source = (lead.source || "").toLowerCase();
      const role = (lead.role || "").toLowerCase();
      if (!source.includes(filterJobType.toLowerCase()) && !role.includes(filterJobType.toLowerCase())) return false;
    }
    if (filterDateFrom) {
      const leadDate = new Date(lead.created_at);
      if (leadDate < new Date(filterDateFrom)) return false;
    }
    if (filterDateTo) {
      const leadDate = new Date(lead.created_at);
      const toDate = new Date(filterDateTo);
      toDate.setHours(23, 59, 59, 999);
      if (leadDate > toDate) return false;
    }
    return true;
  });

  const handleFile = async (file: File) => {
    if (!file.name.endsWith(".csv")) {
      setUploadResult({ success: false, message: "Only .csv files are supported" });
      return;
    }

    setUploading(true);
    setUploadResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      let token = localStorage.getItem("token") || localStorage.getItem("session-token");
      if (!token) {
        const match = document.cookie.match(/(?:^|; )session-token=([^;]+)/);
        if (match) token = match[1];
      }

      const res = await fetch(`${apiBase}/api/leads/import`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = await res.json();

      if (data.success) {
        const rawPreview = data.preview?.leads || data.preview?.preview || data.preview?.data || data.preview || data.leads || data.data || [];
        const previewArray: Record<string, string>[] = Array.isArray(rawPreview) ? rawPreview : [];
        setPreview(previewArray);

        if (previewArray.length > 0) {
          const leadsRes = await apiFetch("/api/leads", {
            method: "POST",
            body: JSON.stringify(
              previewArray.map((row) => ({
                email: row.email || "",
                first_name: row.first_name || "",
                last_name: row.last_name || "",
                company: row.company || "",
                role: row.role || "",
                job_title: row.job_title || row.position || "",
                position: row.position || row.job_title || "",
                source: row.source || row.job_type || "csv_upload",
                engagement_type: row.engagement_type || "job",
                email_account_id: accountId || null,
                status: "new",
              }))
            ),
          });
          const leadsData = await leadsRes.json();
          if (Array.isArray(leadsData.leads)) {
            setLeads((prev) => [...leadsData.leads, ...prev]);
          }
        }
        setUploadResult({ success: true, message: `Imported ${previewArray.length} leads` });
      } else {
        setUploadResult({ success: false, message: data.error || "Failed to parse file" });
      }
    } catch (err: any) {
      setUploadResult({ success: false, message: err.message || "Upload failed" });
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragging(false), []);

  const handleDelete = async (id: string) => {
    try {
      const res = await apiFetch(`/api/leads/${id}`, { method: "DELETE" });
      if (res.ok) {
        setLeads((prev) => prev.filter((l) => l.id !== id));
        setSelectedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      }
    } catch {}
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredLeads.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredLeads.map((l) => l.id)));
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`Delete ${selectedIds.size} selected leads? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await apiFetch("/api/leads/batch-delete", {
        method: "POST",
        body: JSON.stringify({ lead_ids: Array.from(selectedIds) }),
      });
      const data = await res.json();
      if (data.success) {
        setLeads((prev) => prev.filter((l) => !selectedIds.has(l.id)));
        setSelectedIds(new Set());
        setUploadResult({ success: true, message: `Deleted ${data.deleted} leads` });
      } else {
        setUploadResult({ success: false, message: data.error || "Failed to delete leads" });
      }
    } catch (err: any) {
      setUploadResult({ success: false, message: err.message || "Delete failed" });
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setFilterRole("");
    setFilterJobType("");
    setFilterDateFrom("");
    setFilterDateTo("");
  };

  const hasActiveFilters = filterRole || filterJobType || filterDateFrom || filterDateTo;

  return (
    <div className="space-y-4">
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
          dragging ? "border-blue-500 bg-blue-500/10" : "border-slate-700 hover:border-slate-500"
        }`}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
        <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <p className="text-slate-300 font-medium">Drop CSV file here or click to browse</p>
        <p className="text-slate-500 text-sm mt-1">
          Columns: email, first_name, last_name, company, role, job_title, source
        </p>
      </div>

      {uploading && (
        <div className="flex items-center gap-2 text-blue-400 text-sm">
          <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
          Uploading...
        </div>
      )}

      {uploadResult && (
        <div
          className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
            uploadResult.success ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
          }`}
        >
          {uploadResult.success ? (
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          {uploadResult.message}
        </div>
      )}

      {Array.isArray(preview) && preview.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-slate-300 mb-2">Preview</h4>
          <div className="overflow-x-auto max-h-40 border border-white/10 rounded-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-white/[0.04]">
                  {Object.keys(preview[0]).map((key) => (
                    <th key={key} className="px-3 py-2 text-left text-slate-400 font-medium">
                      {key}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.slice(0, 5).map((row, i) => (
                  <tr key={i} className="border-t border-slate-700/50">
                    {Object.values(row).map((val, j) => (
                      <td key={j} className="px-3 py-2 text-slate-300 truncate max-w-[120px]">
                        {renderSafeValue(val)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Filter Bar & Bulk Actions */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-medium text-slate-300">
            Leads ({filteredLeads.length}{hasActiveFilters ? ` of ${leads.length}` : ""})
          </h4>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition ${showFilters ? "bg-blue-500/20 text-blue-400" : "bg-slate-700 text-slate-400 hover:bg-slate-600"}`}
          >
            <Filter className="w-3 h-3" />
            Filters
          </button>
          {hasActiveFilters && (
            <button onClick={clearFilters} className="text-xs text-slate-500 hover:text-slate-300 transition">
              Clear
            </button>
          )}
        </div>

        {selectedIds.size > 0 && (
          <button
            onClick={handleBatchDelete}
            disabled={deleting}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg text-xs font-medium transition disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            {deleting ? "Deleting..." : `Delete Selected (${selectedIds.size})`}
          </button>
        )}
      </div>

      {showFilters && (
        <div className="flex flex-wrap gap-3 p-3 glass rounded-xl">
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              placeholder="Filter by role..."
              className="px-2 py-1 bg-white/[0.03] border border-white/10 rounded-lg text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40 w-36"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={filterJobType}
              onChange={(e) => setFilterJobType(e.target.value)}
              placeholder="Filter by job type..."
              className="px-2 py-1 bg-white/[0.03] border border-white/10 rounded-lg text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40 w-36"
            />
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              value={filterDateFrom}
              onChange={(e) => setFilterDateFrom(e.target.value)}
              className="px-2 py-1 bg-white/[0.03] border border-white/10 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
            />
            <span className="text-slate-500 text-xs">to</span>
            <input
              type="date"
              value={filterDateTo}
              onChange={(e) => setFilterDateTo(e.target.value)}
              className="px-2 py-1 bg-white/[0.03] border border-white/10 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/40"
            />
          </div>
        </div>
      )}

      <div>
        {leads.length === 0 ? (
          <div className="text-center py-8 text-slate-500 text-sm">
            <FileSpreadsheet className="w-8 h-8 mx-auto mb-2 opacity-50" />
            No leads yet. Upload a CSV to get started.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96 border border-white/10 rounded-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#10131f] sticky top-0">
                  <th scope="col" className="px-3 py-2 text-left w-8">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === filteredLeads.length && filteredLeads.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded border-white/15 bg-white/[0.06] text-blue-300 focus:ring-blue-500/40"
                    />
                  </th>
                  <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Email</th>
                  <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Name</th>
                  <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Company</th>
                  <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Role</th>
                  <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Source</th>
                  <th scope="col" className="px-3 py-2 text-left text-slate-400 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2 text-right text-slate-400 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => (
                  <tr key={lead.id} className={`border-t border-white/5 hover:bg-white/[0.04] ${selectedIds.has(lead.id) ? "bg-blue-500/5" : ""}`}>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(lead.id)}
                        onChange={() => toggleSelect(lead.id)}
                        className="rounded border-white/15 bg-white/[0.06] text-blue-300 focus:ring-blue-500/40"
                      />
                    </td>
                    <td className="px-3 py-2 text-slate-300">{renderSafeValue(lead.email)}</td>
                    <td className="px-3 py-2 text-slate-300">
                      {renderSafeValue(lead.first_name) || renderSafeValue(lead.last_name)
                        ? `${renderSafeValue(lead.first_name)} ${renderSafeValue(lead.last_name)}`.trim() || "—"
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-slate-300">{renderSafeValue(lead.company) || "—"}</td>
                    <td className="px-3 py-2 text-slate-300">{renderSafeValue(lead.role) || "—"}</td>
                    <td className="px-3 py-2 text-slate-300">{renderSafeValue(lead.source) || "—"}</td>
                    <td className="px-3 py-2">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-700 text-slate-300 capitalize">
                        {renderSafeValue(lead.status)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => handleDelete(lead.id)}
                        className="p-1 text-slate-500 hover:text-red-400 transition"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
