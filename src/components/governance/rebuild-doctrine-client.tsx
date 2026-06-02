"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function RebuildDoctrineClient({
  openaiConfigured,
  lastRun,
}: {
  openaiConfigured: boolean;
  lastRun?: {
    started_at: string;
    status: string;
    sections_updated: number;
    errors: unknown;
  } | null;
}) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    sectionsUpdated: number;
    decisionsUpdated: number;
    artifactsUpdated: string[];
    errors: string[];
    corpusStats: Record<string, number>;
  } | null>(null);

  async function rebuild() {
    if (!confirm(
      "Rebuild all institutional doctrine from the full historical corpus? This may take several minutes and uses OpenAI."
    )) {
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/governance/rebuild-doctrine", {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Rebuild failed");
        setLoading(false);
        return;
      }
      setResult({
        sectionsUpdated: json.sectionsUpdated ?? 0,
        decisionsUpdated: json.decisionsUpdated ?? 0,
        artifactsUpdated: json.artifactsUpdated ?? [],
        errors: json.errors ?? [],
        corpusStats: json.corpusStats ?? {},
      });
      toast.success(
        `Doctrine rebuild complete — ${json.sectionsUpdated ?? 0} sections updated`
      );
    } catch {
      toast.error("Network error");
    }
    setLoading(false);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-100 bg-amber-50/80 p-4 text-sm text-amber-950">
        <p className="font-medium">What this does</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Scans meetings, concepts, decisions, actions, capital, trees, feedback, lifecycle, and Bible seeds.</li>
          <li>Regenerates synthesized doctrine on every doctrine topic (idempotent).</li>
          <li>Does not delete or overwrite raw meeting records — history stays intact.</li>
          <li>Refreshes governance intelligence, evolution, and chair brief artifacts.</li>
        </ul>
      </div>

      {lastRun ? (
        <p className="text-sm text-slate-600">
          Last run: {new Date(lastRun.started_at).toLocaleString()} — {lastRun.status},{" "}
          {lastRun.sections_updated} sections
          {Array.isArray(lastRun.errors) && lastRun.errors.length > 0
            ? ` (${lastRun.errors.length} errors)`
            : ""}
        </p>
      ) : null}

      <Button
        type="button"
        disabled={!openaiConfigured || loading}
        className="bg-green-700 text-white hover:bg-green-800"
        onClick={rebuild}
      >
        {loading ? "Rebuilding doctrine…" : "Rebuild doctrine from full corpus"}
      </Button>

      {!openaiConfigured ? (
        <p className="text-sm text-slate-500">OPENAI_API_KEY required.</p>
      ) : null}

      {result ? (
        <div className="rounded-xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-200/80">
          <p className="font-medium text-slate-900">Result</p>
          <p className="mt-1 text-slate-600">
            Sections: {result.sectionsUpdated} · Decisions: {result.decisionsUpdated} ·
            Artifacts: {result.artifactsUpdated.join(", ") || "—"}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Corpus: {Object.entries(result.corpusStats)
              .map(([k, v]) => `${k} ${v}`)
              .join(" · ")}
          </p>
          {result.errors.length > 0 ? (
            <ul className="mt-2 list-disc pl-5 text-amber-800">
              {result.errors.slice(0, 12).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
