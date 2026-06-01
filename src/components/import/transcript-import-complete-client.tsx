"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { IMPORT_COMPLETE_KEY, type ImportCompletePayload } from "@/lib/import/import-session-types";
import { ExecutiveSummaryCard } from "@/components/executive-summary-card";

export function TranscriptImportCompleteClient({
  meetingId,
}: {
  meetingId: string;
}) {
  const [payload, setPayload] = useState<ImportCompletePayload | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem(IMPORT_COMPLETE_KEY);
    if (!raw) return;
    try {
      setPayload(JSON.parse(raw) as ImportCompletePayload);
      sessionStorage.removeItem(IMPORT_COMPLETE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  if (!payload) {
    return (
      <div className="text-sm text-slate-600">
        <Link href={`/meetings/${meetingId}`} className="text-green-700">
          View meeting →
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">What changed</h1>
        <p className="mt-1 text-slate-500">{payload.meetingTitle}</p>
      </header>

      <ExecutiveSummaryCard title="New actions" subtitle={`${payload.newActions.length} imported`}>
        {payload.newActions.length ? (
          <ul className="list-inside list-disc text-sm text-slate-700">
            {payload.newActions.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">None</p>
        )}
      </ExecutiveSummaryCard>

      <ExecutiveSummaryCard title="New decisions">
        {payload.newDecisions.length ? (
          <ul className="list-inside list-disc text-sm text-slate-700">
            {payload.newDecisions.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">None</p>
        )}
      </ExecutiveSummaryCard>

      <ExecutiveSummaryCard title="Topics captured">
        {payload.newTopics.length ? (
          <ul className="list-inside list-disc text-sm text-slate-700">
            {payload.newTopics.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">None</p>
        )}
      </ExecutiveSummaryCard>

      <ExecutiveSummaryCard
        title="Plan concepts (memory only)"
        subtitle={`${payload.conceptsCaptured?.length ?? 0} in summary`}
      >
        {payload.conceptsCaptured?.length ? (
          <ul className="list-inside list-disc text-sm text-slate-700">
            {payload.conceptsCaptured.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">None</p>
        )}
      </ExecutiveSummaryCard>

      {(payload.followUps.length > 0 || payload.needsReview.length > 0) && (
        <ExecutiveSummaryCard title="Follow-ups & review">
          {payload.followUps.map((f) => (
            <p key={f} className="text-sm text-slate-700">
              {f}
            </p>
          ))}
          {payload.needsReview.map((f) => (
            <p key={f} className="text-sm text-amber-800">
              Review: {f}
            </p>
          ))}
        </ExecutiveSummaryCard>
      )}

      {payload.governanceUpdated.length > 0 && (
        <ExecutiveSummaryCard title="Knowledge base updated">
          <ul className="text-sm text-slate-700">
            {payload.governanceUpdated.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </ExecutiveSummaryCard>
      )}

      <Link
        href={`/meetings/${meetingId}`}
        className="inline-block text-sm font-medium text-green-700"
      >
        Open meeting →
      </Link>
    </div>
  );
}
