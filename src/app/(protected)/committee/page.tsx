"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { toastSupabaseError } from "@/lib/supabase-errors";
import type { CommitteeMember } from "@/lib/database.types";
import { StatusBadge } from "@/lib/status-badge";
import { PageHeader } from "@/components/page-header";
import { CommitteeMemberForm } from "@/components/committee/committee-member-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { matchesStatusFilter, searchMatchesTitle } from "@/lib/list-filters";

export default function CommitteePage() {
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CommitteeMember | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("committee_members")
      .select("*")
      .order("status")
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

  const filtered = useMemo(() => {
    return members.filter((m) => {
      if (!searchMatchesTitle(m.full_name, search)) return false;
      if (!matchesStatusFilter(m.status, statusFilter)) return false;
      return true;
    });
  }, [members, search, statusFilter]);

  const statuses = useMemo(
    () => ["All", ...Array.from(new Set(members.map((m) => m.status)))],
    [members]
  );

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Committee" />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          className="bg-green-700 text-white hover:bg-green-800 sm:order-2"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          Add Member
        </Button>
        <Input
          placeholder="Search members…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-md bg-white"
        />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {statuses.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium",
              statusFilter === s
                ? "bg-green-700 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200"
            )}
          >
            {s}
          </button>
        ))}
      </div>
      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200/80">
          <p className="text-slate-600">No committee roster yet.</p>
          <p className="mt-2 text-sm text-slate-500">
            Run committee roster seed from System setup, or add members below.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80">
          {filtered.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => {
                  setEditing(m);
                  setDialogOpen(true);
                }}
                className="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-slate-50"
              >
                <div>
                  <p className="font-medium text-slate-900">{m.full_name}</p>
                  <p className="text-sm text-slate-500">{m.role ?? "—"}</p>
                </div>
                <StatusBadge status={m.status} />
              </button>
            </li>
          ))}
        </ul>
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
