import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { PanelCard } from "@/components/panel-card";
import {
  COMMITTEE_OPERATIONS_DOMAINS,
} from "@/lib/governance/dual-system";
import { isClosedOperationalStatus } from "@/lib/operations/action-lifecycle";
import type { ActionItem, CommitteeLifecycleCase } from "@/lib/database.types";

export default async function CommitteeOperationsPage() {
  const supabase = createClient();

  const [actionsRes, casesRes] = await Promise.all([
    supabase.from("action_items").select("id, status, board_relevance"),
    supabase
      .from("committee_lifecycle_cases")
      .select("id, case_status, case_type")
      .neq("case_status", "completed"),
  ]);

  const actions = (actionsRes.data ?? []) as Pick<
    ActionItem,
    "id" | "status" | "board_relevance"
  >[];
  const openActions = actions.filter((a) => !isClosedOperationalStatus(a.status));
  const boardOpen = openActions.filter((a) => a.board_relevance).length;
  const lifecycleOpen = ((casesRes.data ?? []) as CommitteeLifecycleCase[]).length;

  return (
    <div>
      <PageHeader title="Committee operations" />
      <p className="-mt-4 mb-2 max-w-2xl text-base text-slate-500">
        Day-to-day work: initiatives, follow-through, recruitment, and lifecycle
        cases. Completed and archived actions stay searchable but leave this hub.
      </p>
      <p className="mb-8 text-sm text-slate-500">
        <Link href="/committee" className="text-green-700 hover:underline">
          Roster
        </Link>
        {" · "}
        <Link href="/governance" className="text-green-700 hover:underline">
          Institutional memory
        </Link>
      </p>

      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200/80">
          <p className="text-2xl font-semibold text-slate-900">{openActions.length}</p>
          <p className="text-sm text-slate-500">Open action items</p>
        </div>
        <div className="rounded-xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200/80">
          <p className="text-2xl font-semibold text-slate-900">{boardOpen}</p>
          <p className="text-sm text-slate-500">Board-relevant (open)</p>
        </div>
        <div className="rounded-xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200/80">
          <p className="text-2xl font-semibold text-slate-900">{lifecycleOpen}</p>
          <p className="text-sm text-slate-500">Active lifecycle cases</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <PanelCard title="Action items" href="/actions">
          <p className="text-sm text-slate-600">
            Open → In Progress → Waiting → Completed → Archived.
          </p>
        </PanelCard>
        <PanelCard title="Lifecycle cases" href="/committee/lifecycle">
          <p className="text-sm text-slate-600">
            Onboarding, offboarding, and succession planning with roster stages.
          </p>
        </PanelCard>
        <PanelCard title="Committee roster" href="/committee">
          <p className="text-sm text-slate-600">
            Members, roles, and lifecycle stage on each person.
          </p>
        </PanelCard>
        <PanelCard title="Chair command center" href="/chair">
          <p className="text-sm text-slate-600">
            Overdue actions, board prep, and meeting prep (operational only).
          </p>
        </PanelCard>
        <PanelCard title="Meetings" href="/meetings">
          <p className="text-sm text-slate-600">
            Staff sync, decisions, and extracted follow-ups.
          </p>
        </PanelCard>
        <PanelCard title="Communications" href="/communications">
          <p className="text-sm text-slate-600">
            Open member topics for committee response.
          </p>
        </PanelCard>
      </div>

      <section className="mt-10">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Operations scope
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          {COMMITTEE_OPERATIONS_DOMAINS.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
