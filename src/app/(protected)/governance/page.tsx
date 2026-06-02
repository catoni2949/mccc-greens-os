import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { PanelCard } from "@/components/panel-card";
import {
  COMMITTEE_OPERATIONS_DOMAINS,
  INSTITUTIONAL_MEMORY_DOMAINS,
} from "@/lib/governance/dual-system";

export default function GovernanceHubPage() {
  return (
    <div>
      <PageHeader title="Knowledge Base" />
      <p className="-mt-4 mb-8 max-w-2xl text-base text-slate-500">
        Greens OS splits <strong className="font-medium text-slate-700">institutional memory</strong>{" "}
        (doctrine and history) from{" "}
        <strong className="font-medium text-slate-700">committee operations</strong> (active work
        and lifecycle). Archived actions and completed lifecycle cases feed memory; operational
        hubs hide them from day-to-day views.
      </p>

      <section className="mb-10">
        <h2 className="mb-1 text-lg font-semibold text-slate-900">
          Institutional memory
        </h2>
        <p className="mb-4 max-w-2xl text-sm text-slate-600">
          Philosophy, governance standards, historical decisions, strategic evolution, and
          committee history.
        </p>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-slate-500">
          {INSTITUTIONAL_MEMORY_DOMAINS.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <PanelCard title="Institutional doctrine" href="/governance/doctrine">
            <p className="text-sm text-slate-600">
              Course, governance, chair, operational, and continuity wisdom — synthesized from
              all history.
            </p>
          </PanelCard>
          <PanelCard title="Rebuild doctrine" href="/governance/rebuild-doctrine">
            <p className="text-sm text-slate-600">
              Full-corpus retrospective synthesis (admin). Idempotent; meetings unchanged.
            </p>
          </PanelCard>
          <PanelCard title="Committee Bible" href="/governance/bible">
            <p className="text-sm text-slate-600">
              Synthesized standards and operating doctrine by chapter.
            </p>
          </PanelCard>
          <PanelCard title="Governance intelligence" href="/governance/intelligence">
            <p className="text-sm text-slate-600">
              Themes, risks, evolution, institutional read.
            </p>
          </PanelCard>
          <PanelCard title="Onboarding doctrine" href="/governance/onboarding">
            <p className="text-sm text-slate-600">
              Checklists and expectations — how the committee works.
            </p>
          </PanelCard>
          <PanelCard title="Chair handoff" href="/governance/transition">
            <p className="text-sm text-slate-600">
              Succession narrative, transition record, outgoing chair brief.
            </p>
          </PanelCard>
          <PanelCard title="Timeline" href="/timeline">
            <p className="text-sm text-slate-600">
              Chronological committee history and major decisions.
            </p>
          </PanelCard>
          <PanelCard title="Historical backfill" href="/admin/backfill">
            <p className="text-sm text-slate-600">
              Import minutes, transcripts, USGA material into records.
            </p>
          </PanelCard>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-1 text-lg font-semibold text-slate-900">
          Committee operations
        </h2>
        <p className="mb-4 max-w-2xl text-sm text-slate-600">
          Active initiatives, board follow-up, staff coordination, recruitment, and lifecycle
          cases (onboarding / offboarding / succession).
        </p>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-slate-500">
          {COMMITTEE_OPERATIONS_DOMAINS.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <PanelCard title="Operations hub" href="/committee/operations">
            <p className="text-sm text-slate-600">
              Open actions, lifecycle cases, and operational shortcuts.
            </p>
          </PanelCard>
          <PanelCard title="Action items" href="/actions">
            <p className="text-sm text-slate-600">
              Pipeline through Archived — archived items stay searchable.
            </p>
          </PanelCard>
          <PanelCard title="Lifecycle cases" href="/committee/lifecycle">
            <p className="text-sm text-slate-600">
              First-class onboarding, offboarding, and succession records.
            </p>
          </PanelCard>
          <PanelCard title="Committee roster" href="/committee">
            <p className="text-sm text-slate-600">
              Roster with Candidate → Former lifecycle stages.
            </p>
          </PanelCard>
        </div>
      </section>

      <PanelCard title="System setup" href="/admin/setup">
        <p className="text-sm text-slate-600">
          Migrations, seeds, synthesis—no manual SQL.
        </p>
      </PanelCard>

      <p className="mt-8 text-sm text-slate-500">
        <Link href="/chair" className="text-green-700 hover:underline">
          Chair command center
        </Link>
      </p>
    </div>
  );
}
