"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  IMPORT_COMPLETE_KEY,
  IMPORT_SESSION_KEY,
  type ImportReviewSession,
} from "@/lib/import/import-session-types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

function ReviewSection({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">
      <h2 className="text-lg font-semibold text-slate-900">
        {title}{" "}
        <span className="text-sm font-normal text-slate-500">({count} selected)</span>
      </h2>
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function CheckRow({
  checked,
  onChange,
  title,
  meta,
  excerpt,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  meta?: string;
  excerpt?: string | null;
}) {
  return (
    <label className="flex gap-3 rounded-xl border border-slate-100 p-3 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1"
      />
      <span>
        <span className="font-medium text-slate-900">{title}</span>
        {meta ? <span className="ml-2 text-slate-500">{meta}</span> : null}
        {excerpt ? (
          <p className="mt-1 text-xs italic text-slate-600">&ldquo;{excerpt}&rdquo;</p>
        ) : null}
      </span>
    </label>
  );
}

export function TranscriptImportReviewClient() {
  const router = useRouter();
  const [session, setSession] = useState<ImportReviewSession | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const raw = sessionStorage.getItem(IMPORT_SESSION_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as ImportReviewSession;
      setSession({
        ...parsed,
        planConcepts: parsed.planConcepts ?? [],
        treeTracking: parsed.treeTracking ?? [],
        capitalTracking: parsed.capitalTracking ?? [],
        memberFeedback: parsed.memberFeedback ?? [],
      });
    } catch {
      toast.error("Invalid review session");
    }
  }, []);

  async function apply() {
    if (!session) return;
    setSaving(true);
    const res = await fetch("/api/import/transcript/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(session),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      toast.error(data.error ?? "Import failed");
      return;
    }
    sessionStorage.removeItem(IMPORT_SESSION_KEY);
    sessionStorage.setItem(
      IMPORT_COMPLETE_KEY,
      JSON.stringify(data.complete)
    );
    router.push(`/meetings/import/complete?meetingId=${data.meetingId}`);
  }

  if (!session) {
    return (
      <p className="text-sm text-slate-600">
        No review session.{" "}
        <Link href="/meetings/import" className="text-green-700">
          Start import
        </Link>
      </p>
    );
  }

  const sel = {
    concepts: session.planConcepts.filter((c) => c.included).length,
    actions: session.actionItems.filter((a) => a.included).length,
    decisions: session.institutionalDecisions.filter((d) => d.included).length,
    topics: session.meetingTopics.filter((t) => t.included).length,
    trees: session.treeTracking.filter((t) => t.included).length,
    capital: session.capitalTracking.filter((c) => c.included).length,
    feedback: session.memberFeedback.filter((f) => f.included).length,
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-8">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        Review proposed records from{" "}
        <strong>{session.meetingTitle}</strong>. Concepts and plan notes feed
        meeting summary and governance memory — not tasks. Action items require
        a clear owner, deadline, or follow-up in the transcript. Trees and
        capital rows only when explicitly proposed for tracking.
      </div>

      <ReviewSection title="Meeting record" count={1}>
        <div className="space-y-2">
          <LabelBlock label="Summary" />
          <Textarea
            value={session.meetingSummary}
            onChange={(e) =>
              setSession({ ...session, meetingSummary: e.target.value })
            }
            className="min-h-[100px] text-sm"
          />
          <LabelBlock label="Decisions (meeting field)" />
          <Textarea
            value={session.meetingDecisions}
            onChange={(e) =>
              setSession({ ...session, meetingDecisions: e.target.value })
            }
            className="min-h-[80px] text-sm"
          />
        </div>
      </ReviewSection>

      <ReviewSection
        title="Concepts / plan notes"
        count={sel.concepts}
      >
        <p className="text-xs text-slate-500">
          Included items append to the meeting summary and discussion memory. They
          do not create action items.
        </p>
        {session.planConcepts.length === 0 ? (
          <p className="text-sm text-slate-500">None proposed.</p>
        ) : (
          session.planConcepts.map((c, i) => (
            <CheckRow
              key={c.clientKey}
              checked={c.included}
              onChange={(v) => {
                const next = [...session.planConcepts];
                next[i] = { ...c, included: v };
                setSession({ ...session, planConcepts: next });
              }}
              title={c.title}
              meta={`concept · ${Math.round(c.confidence * 100)}%${c.hole_or_area ? ` · ${c.hole_or_area}` : ""}`}
              excerpt={c.source_excerpt}
            />
          ))
        )}
      </ReviewSection>

      <ReviewSection title="Action items" count={sel.actions}>
        {session.actionItems.length === 0 ? (
          <p className="text-sm text-slate-500">None proposed.</p>
        ) : (
          session.actionItems.map((a, i) => (
            <CheckRow
              key={a.clientKey}
              checked={a.included}
              onChange={(v) => {
                const next = [...session.actionItems];
                next[i] = { ...a, included: v };
                setSession({ ...session, actionItems: next });
              }}
              title={a.title}
              meta={`${a.owner ?? "Unassigned"} · ${Math.round(a.confidence * 100)}%`}
              excerpt={a.source_excerpt}
            />
          ))
        )}
      </ReviewSection>

      <ReviewSection title="Institutional decisions" count={sel.decisions}>
        {session.institutionalDecisions.map((d, i) => (
          <CheckRow
            key={d.clientKey}
            checked={d.included}
            onChange={(v) => {
              const next = [...session.institutionalDecisions];
              next[i] = { ...d, included: v };
              setSession({ ...session, institutionalDecisions: next });
            }}
            title={d.title}
            meta={`${Math.round(d.confidence * 100)}%`}
            excerpt={d.source_excerpt}
          />
        ))}
      </ReviewSection>

      {session.treeTracking.length > 0 && (
        <ReviewSection title="Tree tracking" count={sel.trees}>
          {session.treeTracking.map((t, i) => (
            <CheckRow
              key={t.clientKey}
              checked={t.included}
              onChange={(v) => {
                const next = [...session.treeTracking];
                next[i] = { ...t, included: v };
                setSession({ ...session, treeTracking: next });
              }}
              title={t.title}
              meta={`${t.hole_or_area ?? "area n/a"} · ${Math.round(t.confidence * 100)}%`}
              excerpt={t.source_excerpt}
            />
          ))}
        </ReviewSection>
      )}

      {session.capitalTracking.length > 0 && (
        <ReviewSection title="Capital tracking" count={sel.capital}>
          {session.capitalTracking.map((c, i) => (
            <CheckRow
              key={c.clientKey}
              checked={c.included}
              onChange={(v) => {
                const next = [...session.capitalTracking];
                next[i] = { ...c, included: v };
                setSession({ ...session, capitalTracking: next });
              }}
              title={c.title}
              meta={`${c.item_type ?? "capital"} · ${Math.round(c.confidence * 100)}%`}
              excerpt={c.source_excerpt}
            />
          ))}
        </ReviewSection>
      )}

      {session.memberFeedback.length > 0 && (
        <ReviewSection title="Member feedback" count={sel.feedback}>
          {session.memberFeedback.map((f, i) => (
            <CheckRow
              key={f.clientKey}
              checked={f.included}
              onChange={(v) => {
                const next = [...session.memberFeedback];
                next[i] = { ...f, included: v };
                setSession({ ...session, memberFeedback: next });
              }}
              title={f.topic}
              meta={`${Math.round(f.confidence * 100)}%`}
              excerpt={f.source_excerpt ?? f.feedback_text}
            />
          ))}
        </ReviewSection>
      )}

      <ReviewSection title="Meeting topics" count={sel.topics}>
        {session.meetingTopics.map((t, i) => (
          <CheckRow
            key={t.clientKey}
            checked={t.included}
            onChange={(v) => {
              const next = [...session.meetingTopics];
              next[i] = { ...t, included: v };
              setSession({ ...session, meetingTopics: next });
            }}
            title={t.topic_label}
            excerpt={t.source_excerpt}
          />
        ))}
      </ReviewSection>

      <ReviewSection title="People detected" count={session.normalizedPeople.length}>
        <ul className="space-y-2 text-sm">
          {session.normalizedPeople.map((p) => (
            <li key={p.clientKey} className="rounded-lg bg-slate-50 px-3 py-2">
              <span className="font-medium">{p.displayName}</span>
              {p.role ? (
                <span className="text-slate-500"> · {p.role}</span>
              ) : null}
              {p.confidence === "low" || p.needsReview ? (
                <span className="ml-2 text-xs text-amber-700">
                  {p.needsReview ? "review name" : "low confidence"}
                </span>
              ) : null}
              {p.input !== p.displayName ? (
                <span className="block text-xs text-slate-500">
                  As written: {p.input}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </ReviewSection>

      {session.discussionMentions.length > 0 && (
        <ReviewSection
          title="Discussion mentions"
          count={session.discussionMentions.filter((m) => m.included).length}
        >
          {session.discussionMentions.map((m, i) => (
            <CheckRow
              key={m.clientKey}
              checked={m.included}
              onChange={(v) => {
                const next = [...session.discussionMentions];
                next[i] = { ...m, included: v };
                setSession({ ...session, discussionMentions: next });
              }}
              title={m.mention_label}
              excerpt={m.source_excerpt}
            />
          ))}
        </ReviewSection>
      )}

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={saving}
          className="bg-green-700 text-white hover:bg-green-800"
          onClick={apply}
        >
          {saving ? "Importing…" : "Import approved records"}
        </Button>
        <Link href="/meetings/import" className="text-sm text-slate-600">
          ← Back
        </Link>
      </div>
    </div>
  );
}

function LabelBlock({ label }: { label: string }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
      {label}
    </p>
  );
}
