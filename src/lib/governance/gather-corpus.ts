import type { SupabaseClient } from "@supabase/supabase-js";
import type { GovernanceCorpus } from "@/lib/governance/governance-types";
import { keywordsForDoctrineSlug } from "@/lib/governance/doctrine-framework";

const TRANSCRIPT_EXCERPT_STANDARD = 2500;
const TRANSCRIPT_EXCERPT_FULL = 12000;

export type CorpusGatherOptions = {
  scope?: "standard" | "full";
};

export async function gatherGovernanceCorpus(
  supabase: SupabaseClient,
  options?: CorpusGatherOptions
): Promise<GovernanceCorpus> {
  const scope = options?.scope ?? "standard";
  const full = scope === "full";
  const meetingLimit = full ? 200 : 24;
  const transcriptCap = full ? TRANSCRIPT_EXCERPT_FULL : TRANSCRIPT_EXCERPT_STANDARD;

  const [
    meetingsRes,
    decisionsRes,
    sectionsRes,
    projectsRes,
    treesRes,
    capitalRes,
    feedbackRes,
    topicsRes,
    mentionsRes,
    actionsRes,
    transitionsRes,
    lifecycleRes,
  ] = await Promise.all([
    supabase
      .from("meetings")
      .select("id, title, meeting_date, summary, decisions, agenda, raw_transcript")
      .order("meeting_date", { ascending: false })
      .limit(meetingLimit),
    supabase
      .from("institutional_decisions")
      .select("id, title, decision_date, rationale, governance_section_slug")
      .order("decision_date", { ascending: false })
      .limit(full ? 200 : 50),
    supabase
      .from("governance_sections")
      .select("slug, title, body, summary, doctrine_domain")
      .order("sort_order"),
    supabase
      .from("strategic_projects")
      .select("id, title, status, strategic_rationale, notes")
      .limit(full ? 150 : 40),
    supabase
      .from("tree_items")
      .select("id, title, hole_or_area, rationale, notes")
      .limit(full ? 120 : 40),
    supabase
      .from("capital_items")
      .select("id, title, status, priority, notes")
      .limit(full ? 120 : 40),
    supabase.from("member_feedback").select("id, topic, feedback_text, source, status").limit(full ? 80 : 40),
    supabase
      .from("meeting_topics")
      .select("id, meeting_id, topic_label, discussion_count")
      .order("discussion_count", { ascending: false })
      .limit(full ? 120 : 40),
    supabase
      .from("discussion_mentions")
      .select("id, meeting_id, mention_label, excerpt, entity_type")
      .order("created_at", { ascending: false })
      .limit(full ? 300 : 50),
    full
      ? supabase
          .from("action_items")
          .select("id, title, status, owner, board_relevance, notes")
          .order("updated_at", { ascending: false })
          .limit(150)
      : Promise.resolve({ data: [], error: null }),
    full
      ? supabase
          .from("chair_transitions")
          .select("id, outgoing_chair, incoming_chair, effective_date, handoff_summary")
          .order("effective_date", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
    full
      ? supabase
          .from("committee_lifecycle_cases")
          .select("id, case_type, case_status, subject_name, summary")
          .limit(40)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const meetings = (meetingsRes.data ?? []).map((m) => ({
    id: m.id,
    title: m.title,
    meeting_date: m.meeting_date,
    summary: m.summary,
    decisions: m.decisions,
    agenda: m.agenda,
    transcript_excerpt: m.raw_transcript
      ? String(m.raw_transcript).slice(0, transcriptCap)
      : null,
  }));

  const mentions = (mentionsRes.data ?? []).map((m) => ({
    id: m.id,
    meeting_id: m.meeting_id,
    mention_label: m.mention_label,
    excerpt: m.excerpt,
    entity_type: (m as { entity_type?: string }).entity_type ?? null,
  }));

  const plan_concepts = mentions
    .filter((m) => (m.entity_type ?? "").toLowerCase() === "concept")
    .map((m) => ({
      label: m.mention_label,
      excerpt: m.excerpt,
      meeting_id: m.meeting_id,
    }));

  const conceptProjects = ((projectsRes.data ?? []) as { status?: string; title: string; strategic_rationale?: string | null; notes?: string | null; id: string }[])
    .filter((p) => /concept/i.test(p.status ?? ""))
    .map((p) => ({
      label: p.title,
      excerpt: p.strategic_rationale ?? p.notes ?? null,
      meeting_id: "",
    }));

  return {
    scope,
    meetings,
    institutional_decisions: decisionsRes.error ? [] : decisionsRes.data ?? [],
    governance_sections: (sectionsRes.data ?? []).map((s) => ({
      slug: s.slug,
      title: s.title,
      body: s.body,
      summary: s.summary,
    })),
    strategic_projects: (projectsRes.data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      status: p.status,
      rationale: p.strategic_rationale,
    })),
    tree_items: treesRes.data ?? [],
    capital_items: capitalRes.data ?? [],
    member_feedback: feedbackRes.data ?? [],
    meeting_topics: topicsRes.error ? [] : topicsRes.data ?? [],
    discussion_mentions: mentions,
    action_items: actionsRes.error ? undefined : (actionsRes.data ?? []),
    chair_transitions: transitionsRes.error ? undefined : (transitionsRes.data ?? []),
    lifecycle_cases: lifecycleRes.error ? undefined : (lifecycleRes.data ?? []),
    plan_concepts: [...plan_concepts, ...conceptProjects],
  };
}

function matchDoctrineKeywords(blob: string, keywords: string[]): boolean {
  const lower = blob.toLowerCase();
  return keywords.some((k) => lower.includes(k.toLowerCase()));
}

export function corpusSliceForSection(
  corpus: GovernanceCorpus,
  slug: string
): string {
  const section = corpus.governance_sections.find((s) => s.slug === slug);
  const keywords = keywordsForDoctrineSlug(slug);

  const matchText = (blob: string) => matchDoctrineKeywords(blob, keywords);

  const meetings = corpus.meetings.filter((m) => {
    const blob = [m.title, m.summary, m.decisions, m.agenda, m.transcript_excerpt]
      .filter(Boolean)
      .join(" ");
    return matchText(blob) || keywords.length === 0;
  });

  const decisions = corpus.institutional_decisions.filter(
    (d) =>
      d.governance_section_slug === slug ||
      matchText([d.title, d.rationale].filter(Boolean).join(" "))
  );

  const projects = corpus.strategic_projects.filter((p) =>
    matchText([p.title, p.rationale].filter(Boolean).join(" "))
  );
  const trees = corpus.tree_items.filter((t) =>
    matchText([t.title, t.rationale, t.hole_or_area].filter(Boolean).join(" "))
  );
  const capital = corpus.capital_items.filter((c) =>
    matchText([c.title, (c as { notes?: string }).notes].filter(Boolean).join(" "))
  );
  const feedback = corpus.member_feedback.filter((f) =>
    matchText([f.topic, f.feedback_text].filter(Boolean).join(" "))
  );
  const topics = corpus.meeting_topics.filter((t) => matchText(t.topic_label));
  const mentions = corpus.discussion_mentions.filter((m) =>
    matchText([m.mention_label, m.excerpt].filter(Boolean).join(" "))
  );
  const concepts = (corpus.plan_concepts ?? []).filter((c) =>
    matchText([c.label, c.excerpt].filter(Boolean).join(" "))
  );
  const actions = (corpus.action_items ?? []).filter((a) =>
    matchText([a.title, a.notes].filter(Boolean).join(" "))
  );

  const meetingCap = corpus.scope === "full" ? 20 : 8;
  const lines: string[] = [];
  lines.push(`# Doctrine topic: ${section?.title ?? slug}`);
  lines.push(
    "\nSynthesize **institutional doctrine** (how we operate and why), not a meeting recap. Operational one-offs (single leaks, one bridge job) belong in history only — extract enduring principles."
  );
  if (section?.body) lines.push(`\n## Seed / framework\n${section.body.slice(0, 2500)}`);
  if (section?.summary) lines.push(`\nSeed summary: ${section.summary}`);

  if (meetings.length) {
    lines.push("\n## Meetings (events — source material)");
    for (const m of meetings.slice(0, meetingCap)) {
      lines.push(
        `\n### [${m.id}] ${m.title} (${m.meeting_date ?? "undated"})`,
        m.summary ? `Summary: ${m.summary.slice(0, 2000)}` : "",
        m.decisions ? `Decisions: ${m.decisions.slice(0, 1200)}` : "",
        m.transcript_excerpt
          ? `Transcript excerpt: ${m.transcript_excerpt.slice(0, corpus.scope === "full" ? 2000 : 600)}…`
          : ""
      );
    }
  }
  if (decisions.length) {
    lines.push("\n## Institutional decisions");
    for (const d of decisions.slice(0, corpus.scope === "full" ? 25 : 10)) {
      lines.push(`- [${d.id}] ${d.title}: ${d.rationale ?? ""}`);
    }
  }
  if (concepts.length) {
    lines.push("\n## Plan concepts (cross-meeting ideas)");
    for (const c of concepts.slice(0, 15)) {
      lines.push(`- ${c.label}: ${c.excerpt ?? ""}`);
    }
  }
  if (projects.length) {
    lines.push("\n## Strategic projects");
    for (const p of projects.slice(0, 12)) {
      lines.push(`- [${p.id}] ${p.title} (${p.status}): ${p.rationale ?? ""}`);
    }
  }
  if (trees.length) {
    lines.push("\n## Tree program (operational history — infer philosophy only)");
    for (const t of trees.slice(0, 10)) {
      lines.push(`- [${t.id}] ${t.title}: ${t.rationale ?? ""}`);
    }
  }
  if (capital.length) {
    lines.push("\n## Capital (infer process, not single SKUs only)");
    for (const c of capital.slice(0, 10)) {
      lines.push(`- [${c.id}] ${c.title} (${c.status}, ${c.priority})`);
    }
  }
  if (feedback.length) {
    lines.push("\n## Member feedback");
    for (const f of feedback.slice(0, 8)) {
      lines.push(`- [${f.id}] ${f.topic}: ${f.feedback_text ?? ""}`);
    }
  }
  if (actions.length) {
    lines.push("\n## Related actions (patterns only)");
    for (const a of actions.slice(0, 12)) {
      lines.push(`- [${a.id}] ${a.title} (${a.status})${a.board_relevance ? " [board]" : ""}`);
    }
  }
  if (corpus.chair_transitions?.length && /chair|succession|transition/.test(slug)) {
    lines.push("\n## Chair transitions");
    for (const t of corpus.chair_transitions) {
      lines.push(
        `- ${t.outgoing_chair ?? "?"} → ${t.incoming_chair}: ${t.handoff_summary ?? ""}`
      );
    }
  }
  if (corpus.lifecycle_cases?.length && /onboard|offboard|succession|recruit|continuity/.test(slug)) {
    lines.push("\n## Lifecycle cases");
    for (const c of corpus.lifecycle_cases) {
      lines.push(`- ${c.case_type} / ${c.subject_name} (${c.case_status}): ${c.summary ?? ""}`);
    }
  }
  if (topics.length) {
    lines.push("\n## Meeting topics");
    for (const t of topics.slice(0, 12)) {
      lines.push(`- [meeting ${t.meeting_id}] ${t.topic_label} (×${t.discussion_count})`);
    }
  }
  if (mentions.length) {
    lines.push("\n## Discussion mentions");
    for (const m of mentions.slice(0, 12)) {
      lines.push(`- [${m.id}] ${m.mention_label}: ${m.excerpt ?? ""}`);
    }
  }

  if (lines.length < 6) {
    lines.push("\n## Corpus sample (few direct hits — use cross-cutting themes)");
    for (const m of corpus.meetings.slice(0, 8)) {
      lines.push(`- [${m.id}] ${m.title}: ${(m.summary ?? "").slice(0, 300)}`);
    }
  }

  return lines.filter(Boolean).join("\n");
}

export function corpusStats(corpus: GovernanceCorpus): Record<string, number> {
  return {
    meetings: corpus.meetings.length,
    decisions: corpus.institutional_decisions.length,
    sections: corpus.governance_sections.length,
    projects: corpus.strategic_projects.length,
    trees: corpus.tree_items.length,
    capital: corpus.capital_items.length,
    feedback: corpus.member_feedback.length,
    topics: corpus.meeting_topics.length,
    mentions: corpus.discussion_mentions.length,
    actions: corpus.action_items?.length ?? 0,
    concepts: corpus.plan_concepts?.length ?? 0,
    lifecycle_cases: corpus.lifecycle_cases?.length ?? 0,
    chair_transitions: corpus.chair_transitions?.length ?? 0,
  };
}

export function corpusDigest(corpus: GovernanceCorpus): string {
  const lines: string[] = [
    "# Greens Committee institutional corpus digest",
    `Scope: ${corpus.scope}`,
  ];
  const stats = corpusStats(corpus);
  for (const [k, v] of Object.entries(stats)) {
    lines.push(`${k}: ${v}`);
  }
  const meetingCap = corpus.scope === "full" ? 40 : 12;
  for (const m of corpus.meetings.slice(0, meetingCap)) {
    lines.push(
      `\n## ${m.title} (${m.meeting_date ?? ""}) [id:${m.id}]`,
      (m.summary ?? "").slice(0, 800),
      m.decisions?.slice(0, 500) ?? ""
    );
  }
  for (const d of corpus.institutional_decisions.slice(0, corpus.scope === "full" ? 40 : 15)) {
    lines.push(`\nDecision [${d.id}] ${d.title}: ${d.rationale ?? ""}`);
  }
  for (const c of (corpus.plan_concepts ?? []).slice(0, 25)) {
    lines.push(`Concept: ${c.label} — ${c.excerpt ?? ""}`);
  }
  for (const f of corpus.member_feedback.slice(0, 15)) {
    lines.push(`Feedback: ${f.topic} — ${f.feedback_text ?? ""}`);
  }
  return lines.join("\n").slice(0, corpus.scope === "full" ? 120000 : 45000);
}
