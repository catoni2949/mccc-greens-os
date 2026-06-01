"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toastSupabaseError } from "@/lib/supabase-errors";
import type { CommitteeLifecycleCase, CommitteeMember } from "@/lib/database.types";
import {
  LIFECYCLE_CASE_TYPE_LABELS,
  LIFECYCLE_CASE_STATUS_LABELS,
  displayLifecycleStage,
  type LifecycleCaseType,
} from "@/lib/committee/lifecycle";
import { PageHeader } from "@/components/page-header";
import { LifecycleCaseForm } from "@/components/committee/lifecycle-case-form";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type TypeFilter = "all" | LifecycleCaseType;

export default function CommitteeLifecyclePage() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type") as LifecycleCaseType | null;

  const [cases, setCases] = useState<CommitteeLifecycleCase[]>([]);
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(
    typeParam && ["onboarding", "offboarding", "succession"].includes(typeParam)
      ? typeParam
      : "all"
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CommitteeLifecycleCase | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [casesRes, membersRes] = await Promise.all([
      supabase
        .from("committee_lifecycle_cases")
        .select("*")
        .order("updated_at", { ascending: false }),
      supabase.from("committee_members").select("*").order("full_name"),
    ]);
    if (toastSupabaseError(casesRes.error) || toastSupabaseError(membersRes.error)) {
      setLoading(false);
      return;
    }
    setCases((casesRes.data ?? []) as CommitteeLifecycleCase[]);
    setMembers((membersRes.data ?? []) as CommitteeMember[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (typeFilter === "all") return cases;
    return cases.filter((c) => c.case_type === typeFilter);
  }, [cases, typeFilter]);

  const openCount = cases.filter((c) => c.case_status !== "completed").length;

  function openNew() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(row: CommitteeLifecycleCase) {
    setEditing(row);
    setDialogOpen(true);
  }

  const defaultCaseType =
    typeFilter !== "all" ? typeFilter : typeParam ?? undefined;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Committee lifecycle" />
      <p className="-mt-4 mb-4 text-sm text-slate-600">
        Onboarding, offboarding, and chair succession as operational cases — linked
        to roster stages Candidate → Incoming → Active → Departing → Former.
      </p>
      <div className="mb-6 flex flex-wrap gap-3 text-sm">
        <Link href="/committee/operations" className="text-green-700 hover:underline">
          ← Committee operations
        </Link>
        <Link href="/committee" className="text-green-700 hover:underline">
          Roster
        </Link>
        <Link href="/governance/onboarding" className="text-green-700 hover:underline">
          Onboarding checklists (memory)
        </Link>
        <Link href="/governance/transition" className="text-green-700 hover:underline">
          Chair transition (memory)
        </Link>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["onboarding", "Onboarding"],
              ["offboarding", "Offboarding"],
              ["succession", "Succession"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={typeFilter === key ? "default" : "outline"}
              className={
                typeFilter === key ? "bg-green-700 text-white hover:bg-green-800" : ""
              }
              onClick={() => setTypeFilter(key)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Button
          className="bg-green-700 text-white hover:bg-green-800"
          onClick={openNew}
        >
          New case
        </Button>
      </div>

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200/80">
          <p className="text-slate-600">No lifecycle cases yet.</p>
          <p className="mt-2 text-sm text-slate-500">
            {openCount === 0 && cases.length === 0
              ? "Create onboarding when recruiting, offboarding when a member steps down, succession when planning chair handoff."
              : "No cases match this filter."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => openEdit(row)}
                className="w-full rounded-2xl bg-white px-4 py-4 text-left shadow-sm ring-1 ring-slate-200/80 hover:bg-slate-50/80"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900">{row.subject_name}</p>
                    <p className="text-sm text-slate-500">
                      {LIFECYCLE_CASE_TYPE_LABELS[row.case_type as LifecycleCaseType] ??
                        row.case_type}
                      {" · "}
                      {displayLifecycleStage(row.lifecycle_stage)}
                    </p>
                  </div>
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {LIFECYCLE_CASE_STATUS_LABELS[
                      row.case_status as keyof typeof LIFECYCLE_CASE_STATUS_LABELS
                    ] ?? row.case_status}
                  </span>
                </div>
                {row.summary ? (
                  <p className="mt-2 text-sm text-slate-600">{row.summary}</p>
                ) : null}
                {row.effective_date ? (
                  <p className="mt-1 text-xs text-slate-400">
                    Effective {formatDate(row.effective_date)}
                  </p>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit lifecycle case" : "New lifecycle case"}
            </DialogTitle>
          </DialogHeader>
          <LifecycleCaseForm
            caseRow={editing}
            members={members}
            defaultCaseType={defaultCaseType}
            onSuccess={() => {
              setDialogOpen(false);
              setEditing(null);
              load();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
