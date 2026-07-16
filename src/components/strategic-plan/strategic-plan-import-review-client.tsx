"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  STRATEGIC_PLAN_AREAS,
  STRATEGIC_PLAN_REVIEW_SESSION_KEY,
  strategicPlanReviewSessionSchema,
  type StrategicPlanReviewRow,
  type StrategicPlanReviewSession,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";

const AREA_LABELS: Record<(typeof STRATEGIC_PLAN_AREAS)[number], string> = {
  tee_complex: "Tee complex",
  fairway_complex: "Fairway complex",
  green_complex: "Green complex",
  tree_management: "Tree management",
  cart_path: "Cart path",
  rough_area: "Rough area",
  general: "General",
};

export function StrategicPlanImportReviewClient() {
  const router = useRouter();
  const [session, setSession] = useState<StrategicPlanReviewSession | null>(null);
  const [removedRows, setRemovedRows] = useState<StrategicPlanReviewRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem(STRATEGIC_PLAN_REVIEW_SESSION_KEY);
    if (!raw) return;
    try {
      const parsed = strategicPlanReviewSessionSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) throw new Error();
      setSession(parsed.data);
    } catch {
      toast.error("Invalid Strategic Plan review session.");
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    sessionStorage.setItem(
      STRATEGIC_PLAN_REVIEW_SESSION_KEY,
      JSON.stringify(session)
    );
  }, [session]);

  function updateRow(index: number, patch: Partial<StrategicPlanReviewRow>) {
    if (!session) return;
    const recommendations = [...session.recommendations];
    recommendations[index] = { ...recommendations[index], ...patch };
    setSession({ ...session, recommendations });
  }

  function removeRow(index: number) {
    if (!session) return;
    const removed = session.recommendations[index];
    setRemovedRows((prev) => [removed, ...prev]);
    setSession({
      ...session,
      recommendations: session.recommendations.filter((_, i) => i !== index),
    });
  }

  function restoreRow(clientKey: string) {
    if (!session) return;
    const row = removedRows.find((item) => item.clientKey === clientKey);
    if (!row) return;
    setRemovedRows((prev) => prev.filter((item) => item.clientKey !== clientKey));
    setSession({
      ...session,
      recommendations: [...session.recommendations, row],
    });
  }

  function dropAt(index: number) {
    if (!session || dragIndex === null || dragIndex === index) return;
    const recommendations = [...session.recommendations];
    const [moved] = recommendations.splice(dragIndex, 1);
    recommendations.splice(index, 0, moved);
    setSession({ ...session, recommendations });
    setDragIndex(null);
  }

  async function apply() {
    if (!session) return;
    setSaving(true);
    try {
      const response = await fetch("/api/import/strategic-plan/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(session),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? "Import failed.");
        return;
      }
      sessionStorage.removeItem(STRATEGIC_PLAN_REVIEW_SESSION_KEY);
      toast.success(
        result.idempotent
          ? "This batch was already imported."
          : `Imported ${result.recommendationCount} recommendations.`
      );
      router.push(`/strategic-plan/documents/${result.documentId}`);
    } finally {
      setSaving(false);
    }
  }

  if (!session) {
    return (
      <p className="text-sm text-slate-600">
        No review session.{" "}
        <Link
          href="/strategic-plan/documents/import"
          className="text-green-700"
        >
          Start an import
        </Link>
      </p>
    );
  }

  const includedCount = session.recommendations.filter(
    (row) => row.included
  ).length;
  return (
    <div className="space-y-5 pb-10">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        Review {session.documentTitle}. Drag cards to preserve the global source
        order. Questionable excerpts could not be located reliably in the PDF
        text and require particular attention.
      </div>
      {removedRows.length > 0 ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="font-medium text-slate-900">Removed rows</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {removedRows.map((row) => (
              <Button
                key={row.clientKey}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => restoreRow(row.clientKey)}
              >
                Restore hole {row.hole_number}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
      {session.recommendations.map((row, index) => (
        <article
          key={row.clientKey}
          draggable
          onDragStart={() => setDragIndex(index)}
          onDragOver={(event) => event.preventDefault()}
          onDrop={() => dropAt(index)}
          className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className="cursor-grab text-lg text-slate-400"
                title="Drag to reorder"
              >
                ⠿
              </span>
              <span className="text-sm font-semibold text-slate-700">
                Source order {index + 1}
              </span>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={row.included}
                  onChange={(event) =>
                    updateRow(index, { included: event.target.checked })
                  }
                />
                Approve for import
              </label>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => removeRow(index)}
            >
              Delete
            </Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Hole</Label>
                  <select
                    value={row.hole_number}
                    onChange={(event) =>
                      updateRow(index, {
                        hole_number: Number(event.target.value),
                      })
                    }
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    {Array.from({ length: 18 }, (_, i) => i + 1).map((hole) => (
                      <option key={hole} value={hole}>
                        Hole {hole}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Area</Label>
                  <select
                    value={row.area}
                    onChange={(event) =>
                      updateRow(index, {
                        area: event.target
                          .value as StrategicPlanReviewRow["area"],
                      })
                    }
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    {STRATEGIC_PLAN_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {AREA_LABELS[area]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <Label>Recommendation</Label>
                <Textarea
                  value={row.recommendation_text}
                  onChange={(event) =>
                    updateRow(index, {
                      recommendation_text: event.target.value,
                    })
                  }
                  className="mt-2 min-h-[110px]"
                />
              </div>
              <div>
                <Label>Explicit rationale (optional)</Label>
                <Input
                  value={row.rationale ?? ""}
                  onChange={(event) =>
                    updateRow(index, {
                      rationale: event.target.value || null,
                    })
                  }
                  className="mt-2"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label>Source excerpt</Label>
                <span
                  className={
                    row.grounding === "verified"
                      ? "text-xs font-medium text-green-700"
                      : "text-xs font-medium text-amber-700"
                  }
                >
                  {row.grounding === "verified"
                    ? "Located in source"
                    : "Questionable grounding"}
                </span>
              </div>
              {(row.validation_flags ?? []).some((flag) =>
                flag.startsWith("likely_merged:")
              ) ? (
                <p className="mt-1 text-xs font-medium text-amber-800">
                  Likely merged: review and split before import if needed.
                </p>
              ) : null}
              <Textarea
                value={row.source_excerpt ?? ""}
                onChange={(event) =>
                  updateRow(index, {
                    source_excerpt: event.target.value || null,
                    grounding: "questionable",
                  })
                }
                className="mt-2 min-h-[210px] bg-slate-50 text-sm italic"
              />
            </div>
          </div>
        </article>
      ))}
      <div className="sticky bottom-4 flex items-center justify-between rounded-xl border bg-white p-4 shadow-lg">
        <span className="text-sm text-slate-600">
          {includedCount} of {session.recommendations.length} approved
        </span>
        <Button
          onClick={apply}
          disabled={saving || includedCount === 0}
          className="bg-green-700 text-white hover:bg-green-800"
        >
          {saving ? "Importing…" : "Confirm import"}
        </Button>
      </div>
    </div>
  );
}
