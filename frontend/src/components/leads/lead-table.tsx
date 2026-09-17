"use client";

import { useState, useEffect, useCallback } from "react";
import { Upload, Plus, Search, Trash2, Eye } from "lucide-react";
import { ImportDialog } from "./import-dialog";
import { apiFetch } from "@/lib/api";

interface Lead {
  id: string;
  email: string;
  name: string | null;
  first_name: string | null;
  company: string | null;
  role: string | null;
  status: string;
  opportunity_type: string;
  source: string | null;
  created_at: string;
}

const STATUS_COLORS: Record<string, string> = {
  new: "bg-slate-600 text-slate-200",
  pending: "bg-yellow-600/20 text-yellow-400",
  classified: "bg-blue-600/20 text-blue-400",
  generated: "bg-purple-600/20 text-purple-400",
  approved: "bg-green-600/20 text-green-400",
  sent: "bg-green-600/20 text-green-400",
  replied: "bg-cyan-600/20 text-cyan-400",
  positive: "bg-green-600/20 text-green-400",
  negative: "bg-red-600/20 text-red-400",
  bounced: "bg-red-600/20 text-red-400",
  stopped: "bg-slate-600 text-slate-400",
};

export function LeadTable() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [search, setSearch] = useState("");

  const fetchLeads = useCallback(async () => {
    try {
      const res = await apiFetch("/api/leads?limit=100");
      const data = await res.json();
      if (data.success) setLeads(data.leads);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  async function handleImport(leadsData: Record<string, unknown>[]) {
    try {
      const res = await apiFetch("/api/leads", {
        method: "POST",
        body: JSON.stringify(leadsData),
      });
      if (res.ok) fetchLeads();
    } catch {
      // handle
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this lead?")) return;
    await apiFetch(`/api/leads/${id}`, { method: "DELETE" });
    setLeads(leads.filter((l) => l.id !== id));
  }

  const filtered = leads.filter((l) =>
    !search || l.email.toLowerCase().includes(search.toLowerCase()) ||
    (l.name || "").toLowerCase().includes(search.toLowerCase()) ||
    (l.company || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-[#111827] border border-slate-700 rounded-lg text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            placeholder="Search leads..." />
        </div>
        <button onClick={() => setImportOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
          <Upload className="w-4 h-4" /> Import
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 bg-[#111827] border border-slate-800 rounded-xl">
          <p className="text-slate-400 mb-3">No leads yet.</p>
          <button onClick={() => setImportOpen(true)}
            className="text-blue-400 hover:text-blue-300 text-sm">Upload a CSV or XLSX file to import leads.</button>
        </div>
      ) : (
        <div className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left">
                <th className="px-4 py-3 text-slate-400 font-medium">Name</th>
                <th className="px-4 py-3 text-slate-400 font-medium">Email</th>
                <th className="px-4 py-3 text-slate-400 font-medium">Company</th>
                <th className="px-4 py-3 text-slate-400 font-medium">Role</th>
                <th className="px-4 py-3 text-slate-400 font-medium">Status</th>
                <th className="px-4 py-3 text-slate-400 font-medium">Source</th>
                <th className="px-4 py-3 text-slate-400 font-medium w-20"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((lead) => (
                <tr key={lead.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                  <td className="px-4 py-3 text-white">{lead.name || "-"}</td>
                  <td className="px-4 py-3 text-slate-300">{lead.email}</td>
                  <td className="px-4 py-3 text-slate-300">{lead.company || "-"}</td>
                  <td className="px-4 py-3 text-slate-300">{lead.role || "-"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[lead.status] || "bg-slate-600 text-slate-200"}`}>
                      {lead.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-400 text-xs">{lead.source || "-"}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => handleDelete(lead.id)} className="text-slate-500 hover:text-red-400">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onImport={handleImport} />
    </div>
  );
}
