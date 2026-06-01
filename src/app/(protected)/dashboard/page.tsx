import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDate, todayIsoDate } from "@/lib/format";
import { ExecutiveSummaryCard } from "@/components/executive-summary-card";
import type { ActionItem, Meeting, StrategicProject } from "@/lib/database.types";
import { isClosedOperationalStatus } from "@/lib/operations/action-lifecycle";

export default async function DashboardPage() {
  const supabase = createClient();
  const today = todayIsoDate();

  const [actionsRes, meetingsRes, projectsRes, decisionsRes] = await Promise.all([
    supabase.from("action_items").select("*"),
    supabase
      .from("meetings")
      .select("*")
      .gte("meeting_date", today)
      .order("meeting_date", { ascending: true })
      .limit(5),
    supabase
      .from("strategic_projects")
      .select("*")
      .order("priority_tier", { ascending: true, nullsFirst: false })
      .limit(8),
    supabase
      .from("meetings")
      .select("id, title, meeting_date, decisions")
      .not("decisions", "is", null)
      .neq("decisions", "")
      .order("meeting_date", { ascending: false })
      .limit(2),
  ]);

  const openActions = ((actionsRes.data ?? []) as ActionItem[]).filter(
    (a) => !isClosedOperationalStatus(a.status)
  );
  const aging = openActions
    .filter((a) => (a.due_date && a.due_date < today) || a.priority === "High")
    .slice(0, 6);
  const upcomingMeetings = (meetingsRes.data ?? []) as Meeting[];
  const nextMeeting = upcomingMeetings[0] ?? null;

  const projects = (projectsRes.data ?? []) as StrategicProject[];
  const priorities = projects
    .filter((p) => {
      const s = p.status?.toLowerCase() ?? "";
      return s !== "completed" && s !== "deferred" && s !== "cancelled";
    })
    .slice(0, 5);

  const recentDecisions = (decisionsRes.data ?? []) as Pick<
    Meeting,
    "id" | "title" | "meeting_date" | "decisions"
  >[];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="px-1 pt-1">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          Home
        </h1>
        <p className="mt-1 text-base text-slate-500">
          Greens Committee · {formatDate(today)}
        </p>
      </header>

      <ExecutiveSummaryCard
        title="Import Transcript"
        subtitle="Extraction and review"
        href="/meetings/import"
      >
        <p className="text-sm text-slate-600">
          Upload transcript, email, or meeting notes for extraction and review.
        </p>
      </ExecutiveSummaryCard>

      {nextMeeting ? (
        <ExecutiveSummaryCard
          title="Next meeting"
          subtitle={formatDate(nextMeeting.meeting_date)}
          href={`/meetings/${nextMeeting.id}`}
        >
          <p className="text-xl font-medium text-slate-900">{nextMeeting.title}</p>
          {nextMeeting.status ? (
            <p className="mt-2 text-sm text-slate-500">{nextMeeting.status}</p>
          ) : null}
        </ExecutiveSummaryCard>
      ) : (
        <ExecutiveSummaryCard title="Next meeting" subtitle="Nothing scheduled">
          <p className="text-sm text-slate-500">
            Add a meeting when the committee calendar is set.
          </p>
          <Link
            href="/meetings/new"
            className="mt-3 inline-block text-sm font-medium text-green-700"
          >
            Schedule meeting →
          </Link>
        </ExecutiveSummaryCard>
      )}

      <ExecutiveSummaryCard
        title="Recent decisions"
        subtitle="From meeting records"
        href="/meetings"
      >
        {recentDecisions.length === 0 ? (
          <p className="text-sm leading-relaxed text-slate-500">
            Decisions appear here after you capture minutes or transcripts in
            Meetings.
          </p>
        ) : (
          <ul className="space-y-4">
            {recentDecisions.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/meetings/${m.id}`}
                  className="text-sm font-medium text-slate-900 hover:text-green-800"
                >
                  {m.title}
                </Link>
                <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-slate-600">
                  {m.decisions}
                </p>
              </li>
            ))}
          </ul>
        )}
      </ExecutiveSummaryCard>

      <ExecutiveSummaryCard
        title="Aging action items"
        subtitle={`${openActions.length} open`}
        href="/actions"
      >
        {aging.length === 0 ? (
          <p className="text-sm text-slate-500">
            No overdue or high-priority actions. Items from meeting extraction
            will show here.
          </p>
        ) : (
          <ul className="space-y-3">
            {aging.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 text-sm">
                <span className="font-medium text-slate-900">{a.title}</span>
                <span className="shrink-0 text-slate-500">
                  {a.due_date ? formatDate(a.due_date) : a.priority}
                </span>
              </li>
            ))}
          </ul>
        )}
      </ExecutiveSummaryCard>

      <ExecutiveSummaryCard
        title="Strategic priorities"
        subtitle="Course plan"
        href="/course-plan"
      >
        {priorities.length === 0 ? (
          <p className="text-sm text-slate-500">
            No projects yet. Import from transcripts or add under Course Plan.
          </p>
        ) : (
          <ul className="space-y-3">
            {priorities.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/strategic-plan/${p.id}`}
                  className="text-sm font-medium text-slate-900 hover:text-green-800"
                >
                  {p.title}
                </Link>
                {p.priority_tier ? (
                  <p className="text-xs text-slate-500">{p.priority_tier}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </ExecutiveSummaryCard>

      {upcomingMeetings.length > 1 ? (
        <ExecutiveSummaryCard title="Coming up" href="/meetings">
          <ul className="space-y-2 text-sm">
            {upcomingMeetings.slice(1).map((m) => (
              <li key={m.id}>
                <Link
                  href={`/meetings/${m.id}`}
                  className="font-medium text-slate-900"
                >
                  {m.title}
                </Link>
                <span className="text-slate-500"> · {formatDate(m.meeting_date)}</span>
              </li>
            ))}
          </ul>
        </ExecutiveSummaryCard>
      ) : null}
    </div>
  );
}
