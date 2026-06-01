"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { toastSupabaseError } from "@/lib/supabase-errors";
import type { CommitteeMember } from "@/lib/database.types";
import { PageHeader } from "@/components/page-header";
import { CommitteeMemberForm } from "@/components/committee/committee-member-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  displayMemberStatus,
  groupMembersForDisplay,
  isActiveRosterMember,
} from "@/lib/committee/roster";
import { defaultLifecycleStageForMember, displayLifecycleStage } from "@/lib/committee/lifecycle";

function RosterRow({
  member,
  onEdit,
}: {
  member: CommitteeMember;
  onEdit: (m: CommitteeMember) => void;
}) {
  const stage = displayLifecycleStage(defaultLifecycleStageForMember(member));
  return (
    <button
      type="button"
      onClick={() => onEdit(member)}
      className="flex w-full items-center justify-between border-b border-slate-100 px-4 py-3.5 text-left last:border-0 hover:bg-slate-50/80"
    >
      <div className="min-w-0 pr-3">
        <p className="font-medium text-slate-900">{member.full_name}</p>
        <p className="text-sm text-slate-500">{member.role ?? "—"}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs font-medium text-slate-600">{stage}</p>
        <p className="text-xs uppercase tracking-wide text-slate-400">
          {displayMemberStatus(member.status)}
        </p>
      </div>
    </button>
  );
}

export default function CommitteePage() {
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showFormer, setShowFormer] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CommitteeMember | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("committee_members")
      .select("*")
      .order("member_type")
      .order("full_name");
    if (toastSupabaseError(error)) {
      setLoading(false);
      return;
    }
    setMembers((data ?? []) as CommitteeMember[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sections = useMemo(
    () => groupMembersForDisplay(members, { showFormer, search }),
    [members, showFormer, search]
  );

  const activeCount = useMemo(
    () => members.filter((m) => isActiveRosterMember(m)).length,
    [members]
  );

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Committee" />
      <p className="-mt-4 mb-4 flex flex-wrap gap-x-3 gap-y-1 text-sm">
        <Link href="/committee/operations" className="text-green-700 hover:underline">
          Operations hub
        </Link>
        <Link href="/committee/lifecycle" className="text-green-700 hover:underline">
          Lifecycle cases
        </Link>
      </p>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-md bg-white"
        />
        <Button
          className="bg-green-700 text-white hover:bg-green-800 sm:shrink-0"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          Add Member
        </Button>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <input
          id="show-former"
          type="checkbox"
          checked={showFormer}
          onChange={(e) => setShowFormer(e.target.checked)}
          className="rounded border-slate-300"
        />
        <Label htmlFor="show-former" className="cursor-pointer text-sm text-slate-700">
          Show Former Members
        </Label>
      </div>

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : sections.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200/80">
          <p className="text-slate-600">No committee roster yet.</p>
          <p className="mt-2 text-sm text-slate-500">
            Run the committee roster seed from Admin → Setup, or add members below.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map((section) => (
            <section key={section.sectionLabel}>
              <h2 className="mb-2 px-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {section.sectionLabel}
              </h2>
              <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80">
                {section.members.map((m) => (
                  <RosterRow
                    key={m.id}
                    member={m}
                    onEdit={(member) => {
                      setEditing(member);
                      setDialogOpen(true);
                    }}
                  />
                ))}
              </div>
            </section>
          ))}
          {!showFormer && activeCount > 0 ? (
            <p className="px-4 text-center text-xs text-slate-500">
              {activeCount} active · former members hidden
            </p>
          ) : null}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Member" : "Add Committee Member"}
            </DialogTitle>
          </DialogHeader>
          <CommitteeMemberForm
            member={editing}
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
