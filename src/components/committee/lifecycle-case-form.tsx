"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { toastSupabaseError } from "@/lib/supabase-errors";
import type { CommitteeLifecycleCase, CommitteeMember } from "@/lib/database.types";
import {
  COMMITTEE_LIFECYCLE_STAGES,
  defaultStageForCaseType,
  LIFECYCLE_CASE_STATUSES,
  LIFECYCLE_CASE_TYPE_LABELS,
  LIFECYCLE_CASE_TYPES,
  LIFECYCLE_CASE_STATUS_LABELS,
  LIFECYCLE_STAGE_LABELS,
  type LifecycleCaseType,
} from "@/lib/committee/lifecycle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function LifecycleCaseForm({
  caseRow,
  members,
  defaultCaseType,
  onSuccess,
}: {
  caseRow?: CommitteeLifecycleCase | null;
  members: CommitteeMember[];
  defaultCaseType?: LifecycleCaseType;
  onSuccess: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const initialType = (caseRow?.case_type ??
    defaultCaseType ??
    "onboarding") as LifecycleCaseType;

  const [form, setForm] = useState({
    case_type: initialType,
    lifecycle_stage:
      caseRow?.lifecycle_stage ?? defaultStageForCaseType(initialType),
    case_status: caseRow?.case_status ?? "planned",
    committee_member_id: caseRow?.committee_member_id ?? "",
    subject_name: caseRow?.subject_name ?? "",
    effective_date: caseRow?.effective_date ?? "",
    summary: caseRow?.summary ?? "",
    notes: caseRow?.notes ?? "",
  });

  useEffect(() => {
    if (caseRow) {
      setForm({
        case_type: caseRow.case_type as LifecycleCaseType,
        lifecycle_stage: caseRow.lifecycle_stage,
        case_status: caseRow.case_status,
        committee_member_id: caseRow.committee_member_id ?? "",
        subject_name: caseRow.subject_name,
        effective_date: caseRow.effective_date ?? "",
        summary: caseRow.summary ?? "",
        notes: caseRow.notes ?? "",
      });
    }
  }, [caseRow]);

  function onCaseTypeChange(caseType: LifecycleCaseType) {
    setForm((f) => ({
      ...f,
      case_type: caseType,
      lifecycle_stage: caseRow
        ? f.lifecycle_stage
        : defaultStageForCaseType(caseType),
    }));
  }

  function onMemberPick(memberId: string) {
    const m = members.find((x) => x.id === memberId);
    setForm((f) => ({
      ...f,
      committee_member_id: memberId,
      subject_name: m?.full_name ?? f.subject_name,
    }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.subject_name.trim()) {
      toast.error("Subject name is required");
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const payload = {
      case_type: form.case_type,
      lifecycle_stage: form.lifecycle_stage,
      case_status: form.case_status,
      committee_member_id: form.committee_member_id || null,
      subject_name: form.subject_name.trim(),
      effective_date: form.effective_date || null,
      summary: form.summary.trim() || null,
      notes: form.notes.trim() || null,
    };

    if (caseRow?.id) {
      const { error } = await supabase
        .from("committee_lifecycle_cases")
        .update(payload)
        .eq("id", caseRow.id);
      if (toastSupabaseError(error)) {
        setSaving(false);
        return;
      }
      toast.success("Lifecycle case updated");
    } else {
      const { error } = await supabase
        .from("committee_lifecycle_cases")
        .insert(payload);
      if (toastSupabaseError(error)) {
        setSaving(false);
        return;
      }
      toast.success("Lifecycle case created");
    }
    onSuccess();
    setSaving(false);
  }

  const rosterOptions = members.filter(
    (m) => m.member_type !== "former" || form.case_type === "offboarding"
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Case type</Label>
          <Select
            value={form.case_type}
            onValueChange={(v) => onCaseTypeChange(v as LifecycleCaseType)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LIFECYCLE_CASE_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {LIFECYCLE_CASE_TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Case status</Label>
          <Select
            value={form.case_status}
            onValueChange={(v) =>
              setForm((f) => ({ ...f, case_status: v ? String(v) : f.case_status }))
            }
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LIFECYCLE_CASE_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {LIFECYCLE_CASE_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label>Lifecycle stage</Label>
        <Select
          value={form.lifecycle_stage}
          onValueChange={(v) =>
            setForm((f) => ({
              ...f,
              lifecycle_stage: v ? String(v) : f.lifecycle_stage,
            }))
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMMITTEE_LIFECYCLE_STAGES.map((s) => (
              <SelectItem key={s} value={s}>
                {LIFECYCLE_STAGE_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Linked roster member (optional)</Label>
        <Select
          value={form.committee_member_id || "__none__"}
          onValueChange={(v) =>
            v === "__none__"
              ? setForm((f) => ({ ...f, committee_member_id: "" }))
              : onMemberPick(String(v))
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select member" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">None</SelectItem>
            {rosterOptions.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.full_name}
                {m.role ? ` — ${m.role}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="subject">Subject name *</Label>
        <Input
          id="subject"
          value={form.subject_name}
          onChange={(e) =>
            setForm((f) => ({ ...f, subject_name: e.target.value }))
          }
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="effective">Effective date</Label>
        <Input
          id="effective"
          type="date"
          value={form.effective_date}
          onChange={(e) =>
            setForm((f) => ({ ...f, effective_date: e.target.value }))
          }
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="summary">Summary</Label>
        <Input
          id="summary"
          value={form.summary}
          onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          value={form.notes}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          rows={3}
        />
      </div>
      <Button
        type="submit"
        disabled={saving}
        className="w-full bg-green-700 text-white hover:bg-green-800"
      >
        {saving ? "Saving…" : caseRow?.id ? "Save case" : "Create case"}
      </Button>
    </form>
  );
}
