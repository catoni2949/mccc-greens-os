import type { SupabaseClient } from "@supabase/supabase-js";
import { actionIsOverdue } from "@/lib/action-workflow";
import { isClosedOperationalStatus } from "@/lib/operations/action-lifecycle";
import { buildMeetingPrepTopics } from "@/lib/operational-memory/chair-dashboard";
import type {
  ActionItem,
  CommitteeLifecycleCase,
  CommitteeMember,
  MemberFeedback,
  StrategicProject,
} from "@/lib/database.types";

export type ChairCommandPanel = {
  id: string;
  title: string;
  description?: string;
  href?: string;
  items: { label: string; href: string; meta?: string; reason?: string }[];
};

export type ChairCommandCenterData = {
  panels: ChairCommandPanel[];
  generatedAt: string;
};

export async function buildChairCommandCenter(
  supabase: SupabaseClient
): Promise<ChairCommandCenterData> {
  const [
    actionsRes,
    projectsRes,
    feedbackRes,
    membersRes,
    lifecycleRes,
    meetingsRes,
  ] = await Promise.all([
    supabase.from("action_items").select("*"),
    supabase.from("strategic_projects").select("*").order("priority_tier"),
    supabase
      .from("member_feedback")
      .select("*")
      .eq("status", "Open")
      .limit(20),
    supabase.from("committee_members").select("*"),
    supabase
      .from("committee_lifecycle_cases")
      .select("*")
      .neq("case_status", "completed")
      .limit(30),
    supabase
      .from("meetings")
      .select("id, title, meeting_date, status, agenda")
      .order("meeting_date", { ascending: true })
      .limit(8),
  ]);

  const actions = (actionsRes.data ?? []) as ActionItem[];
  const open = actions.filter((a) => !isClosedOperationalStatus(a.status));
  const waiting = open.filter((a) => (a.status ?? "").toLowerCase() === "waiting");
  const boardSensitive = open.filter((a) => a.board_relevance);
  const overdue = open.filter((a) => actionIsOverdue(a.due_date, a.status));

  const projects = (projectsRes.data ?? []) as StrategicProject[];
  const activeStrategic = projects.filter((p) => {
    const s = (p.status ?? "").toLowerCase();
    return s !== "completed" && s !== "cancelled" && s !== "deferred";
  });
  const implementation = activeStrategic.filter((p) =>
    /implement|active|in progress|phase/i.test(p.status ?? "")
  );

  const feedback = (feedbackRes.data ?? []) as MemberFeedback[];
  const members = (membersRes.data ?? []) as CommitteeMember[];
  const lifecycle = (lifecycleRes.error ? [] : lifecycleRes.data ?? []) as CommitteeLifecycleCase[];

  const candidates = members.filter(
    (m) =>
      m.lifecycle_stage === "candidate" ||
      (m.member_type === "committee" && m.lifecycle_stage === "incoming_member")
  );
  const vacancies = lifecycle.filter((c) => c.case_type === "onboarding" && c.case_status !== "completed");
  const onboarding = lifecycle.filter((c) => c.case_type === "onboarding");
  const succession = lifecycle.filter((c) => c.case_type === "succession");

  const agendaRecs = await buildMeetingPrepTopics(supabase);

  const upcomingDecisions = open
    .filter(
      (a) =>
        a.board_relevance ||
        /approve|board|vote|decision/i.test(`${a.title} ${a.notes ?? ""}`)
    )
    .slice(0, 10);

  const panels: ChairCommandPanel[] = [
    {
      id: "strategic",
      title: "Open strategic initiatives",
      href: "/strategic-plan",
      items: activeStrategic.slice(0, 8).map((p) => ({
        label: p.title,
        href: `/strategic-plan/${p.id}`,
        meta: p.priority_tier ?? p.status ?? undefined,
      })),
    },
    {
      id: "implementation",
      title: "Strategic plan implementation",
      href: "/course-plan",
      items: implementation.slice(0, 8).map((p) => ({
        label: p.title,
        href: `/strategic-plan/${p.id}`,
        meta: p.status ?? undefined,
      })),
    },
    {
      id: "decisions",
      title: "Upcoming decisions",
      href: "/actions",
      items: upcomingDecisions.map((a) => ({
        label: a.title,
        href: `/actions/${a.id}`,
        meta: a.owner ?? undefined,
      })),
    },
    {
      id: "board",
      title: "Board-sensitive topics",
      href: "/actions",
      items: boardSensitive.slice(0, 10).map((a) => ({
        label: a.title,
        href: `/actions/${a.id}`,
        meta: a.priority,
      })),
    },
    {
      id: "members",
      title: "Member concerns",
      href: "/communications",
      items: feedback.map((f) => ({
        label: f.topic,
        href: "/communications",
        meta: f.category ?? undefined,
      })),
    },
    {
      id: "vacancies",
      title: "Committee vacancies & recruitment",
      href: "/committee/lifecycle?type=onboarding",
      items: [
        ...vacancies.map((c) => ({
          label: c.subject_name,
          href: "/committee/lifecycle",
          meta: c.case_status,
        })),
        ...candidates.map((m) => ({
          label: m.full_name,
          href: "/committee",
          meta: m.lifecycle_stage ?? "candidate",
        })),
      ].slice(0, 8),
    },
    {
      id: "onboarding",
      title: "Onboarding progress",
      href: "/committee/lifecycle?type=onboarding",
      items: onboarding.map((c) => ({
        label: c.subject_name,
        href: "/committee/lifecycle",
        meta: `${c.case_status}`,
      })),
    },
    {
      id: "succession",
      title: "Succession risks",
      href: "/committee/lifecycle?type=succession",
      items: succession.map((c) => ({
        label: c.subject_name,
        href: "/committee/lifecycle",
        meta: c.case_status,
        reason: c.summary ?? undefined,
      })),
    },
    {
      id: "agenda",
      title: "Agenda recommendations",
      href: "/meetings",
      items: agendaRecs.map((t) => ({
        label: t.label,
        href: t.href,
        meta: t.reason,
      })),
    },
    {
      id: "waiting",
      title: "Waiting on",
      href: "/actions",
      items: waiting.slice(0, 12).map((a) => ({
        label: a.title,
        href: `/actions/${a.id}`,
        meta: a.owner ?? undefined,
      })),
    },
    {
      id: "overdue",
      title: "Overdue follow-through",
      href: "/actions",
      items: overdue.slice(0, 10).map((a) => ({
        label: a.title,
        href: `/actions/${a.id}`,
        meta: a.due_date ?? undefined,
      })),
    },
  ];

  const nextMeeting = (meetingsRes.data ?? []).find(
    (m) => m.status?.toLowerCase() !== "completed"
  );
  if (nextMeeting) {
    panels.unshift({
      id: "next-meeting",
      title: "Next meeting",
      href: `/meetings/${nextMeeting.id}`,
      items: [
        {
          label: nextMeeting.title,
          href: `/meetings/${nextMeeting.id}`,
          meta: nextMeeting.meeting_date ?? undefined,
        },
      ],
    });
  }

  return {
    panels: panels.filter((p) => p.items.length > 0 || p.id === "next-meeting"),
    generatedAt: new Date().toISOString(),
  };
}
