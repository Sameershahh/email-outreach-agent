"use client";

import { useState, useEffect, useCallback } from "react";
import { FileText, Plus, Loader2, CheckCircle2, Replace, RefreshCw } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface PromptResponse {
  success?: boolean;
  data?: { system_prompt?: string };
  system_prompt?: string;
}

function readPrompt(data: PromptResponse): string {
  return data?.data?.system_prompt ?? data?.system_prompt ?? "";
}

export function PromptTab() {
  const [current, setCurrent] = useState("");
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const fetchPrompt = useCallback(async () => {
    try {
      const res = await apiFetch("/api/whatsapp/prompt");
      const data: PromptResponse = await res.json();
      if (!res.ok) throw new Error("Failed to load prompt");
      setCurrent(readPrompt(data));
    } catch (err: any) {
      setMessage({ type: "error", text: err?.message || "Failed to load prompt" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPrompt();
  }, [fetchPrompt]);

  async function save(mode: "append" | "replace") {
    if (!draft.trim() || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await apiFetch("/api/whatsapp/prompt", {
        method: "POST",
        body: JSON.stringify({ prompt: draft.trim(), mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save prompt");
      setCurrent(readPrompt(data as PromptResponse));
      setDraft("");
      setMessage({
        type: "ok",
        text: mode === "replace" ? "Prompt replaced." : "Prompt saved (appended to the existing prompt).",
      });
    } catch (err: any) {
      setMessage({ type: "error", text: err?.message || "Failed to save prompt" });
    } finally {
      setSaving(false);
    }
  }

  async function resetSessions() {
    if (resetting) return;
    setResetting(true);
    setMessage(null);
    try {
      const res = await apiFetch("/api/whatsapp/sessions/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset sessions");
      setMessage({
        type: "ok",
        text: "Sessions reset. Every chat will run the latest Typebot flow on its next message.",
      });
    } catch (err: any) {
      setMessage({ type: "error", text: err?.message || "Failed to reset sessions" });
    } finally {
      setResetting(false);
    }
  }

  const lines = current ? current.split("\n").length : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-white">Current prompt</h2>
          <span className="text-xs text-slate-500">
            {lines} line{lines === 1 ? "" : "s"}
          </span>
        </div>
        {loading ? (
          <div className="text-center py-10 text-slate-400 text-sm">Loading...</div>
        ) : current ? (
          <pre className="flex-1 max-h-[50vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-lg p-4 text-xs text-slate-300 whitespace-pre-wrap break-words font-mono">
            {current}
          </pre>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center py-10 text-slate-500 text-sm gap-2">
            <FileText className="w-8 h-8 text-slate-700" />
            <p>No prompt saved yet.</p>
            <p className="text-xs">Add one below and it becomes the bot&apos;s instructions.</p>
          </div>
        )}
      </div>

      <div className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white mb-1">Add to the prompt</h2>
          <p className="text-xs text-slate-500 mb-3">
            Saving appends this text to the existing prompt. The single prompt is saved in the database and used by
            Typebot for every reply.
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type the instructions/rules to add for the bot..."
            rows={8}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 resize-y"
          />
        </div>

        {message && (
          <div
            className={`px-3 py-2 rounded-lg text-xs border flex items-center gap-2 ${
              message.type === "ok"
                ? "bg-green-500/10 border-green-500/20 text-green-400"
                : "bg-red-500/10 border-red-500/20 text-red-400"
            }`}
          >
            {message.type === "ok" ? <CheckCircle2 className="w-3.5 h-3.5" /> : null}
            {message.text}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => save("append")}
            disabled={saving || !draft.trim()}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            Append & Save
          </button>
          <button
            onClick={() => save("replace")}
            disabled={saving || !draft.trim()}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-300 rounded-lg text-sm font-medium"
          >
            <Replace className="w-4 h-4" />
            Replace whole prompt
          </button>
          <button
            onClick={fetchPrompt}
            disabled={saving}
            className="text-sm text-slate-400 hover:text-white disabled:opacity-50"
          >
            Reload
          </button>
        </div>

        <div className="border-t border-slate-800 pt-4 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-slate-500 leading-relaxed">
            After you edit the flow in Typebot, press this so existing chats start using it on their next message.
            Chats also refresh automatically after ~30 minutes idle.
          </p>
          <button
            onClick={resetSessions}
            disabled={resetting}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 rounded-lg text-sm font-medium"
          >
            {resetting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Apply latest Typebot flow
          </button>
        </div>
      </div>
    </div>
  );
}