import type { SupabaseClient } from "@supabase/supabase-js";
import {
  recordDiscussionMention,
  upsertMeetingTopic,
} from "@/lib/operational-memory/persist-mentions";
import { mentionKeyFromTitle } from "@/lib/operational-memory/text-similarity";
import { normalizeOwnerName } from "@/lib/import/person-normalization";
import type { ImportReviewSession } from "@/lib/import/import-session-types";

function buildSummaryWithConcepts(
  baseSummary: string,
  concepts: { title: string; notes: string | null; hole_or_area: string | null }[]
): string {
  if (!concepts.length) return baseSummary;
  const lines = concepts.map((c) => {
    const area = c.hole_or_area ? ` (${c.hole_or_area})` : "";
    const note = c.notes ? `: ${c.notes}` : "";
    return `- ${c.title}${area}${note}`;
  });
  return [
    baseSummary.trim(),
    "",
    "## Plan concepts (discussion — not assigned tasks)",
    ...lines,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function applyTranscriptImport(
  supabase: SupabaseClient,
  session: ImportReviewSession
): Promise<{
  meetingId: string;
  created: {
    actions: number;
    decisions: number;
    topics: number;
    mentions: number;
    governance: number;
    concepts: number;
    trees: number;
    capital: number;
    feedback: number;
  };
  actionTitles: string[];
  decisionTitles: string[];
  topicLabels: string[];
  conceptTitles: string[];
}> {
  let meetingId = session.existingMeetingId;

  const includedConcepts = session.planConcepts.filter((r) => r.included);
  const summary = buildSummaryWithConcepts(
    session.meetingSummary,
    includedConcepts
  );

  if (meetingId) {
    await supabase
      .from("meetings")
      .update({
        title: session.meetingTitle,
        meeting_date: session.meetingDate,
        attendees: session.attendees,
        raw_transcript: session.rawText.slice(0, 50000),
        summary,
        decisions: session.meetingDecisions || null,
        status: "Completed",
      })
      .eq("id", meetingId);
  } else {
    const { data, error } = await supabase
      .from("meetings")
      .insert({
        title: session.meetingTitle,
        meeting_date: session.meetingDate,
        meeting_type: "Greens Committee",
        status: "Completed",
        attendees: session.attendees,
        raw_transcript: session.rawText.slice(0, 50000),
        summary,
        decisions: session.meetingDecisions || null,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Meeting create failed");
    meetingId = data.id;
  }

  if (!meetingId) throw new Error("Meeting id missing after create/update");

  const actionTitles: string[] = [];
  const decisionTitles: string[] = [];
  const topicLabels: string[] = [];
  const conceptTitles: string[] = [];
  let actions = 0;
  let decisions = 0;
  let topics = 0;
  let mentions = 0;
  let governance = 0;
  let concepts = 0;
  let trees = 0;
  let capital = 0;
  let feedback = 0;

  for (const row of includedConcepts) {
    await recordDiscussionMention(supabase, {
      meetingId,
      entityType: "concept",
      label: row.title,
      excerpt: row.source_excerpt ?? row.notes,
    });
    if (row.hole_or_area?.trim()) {
      const { error } = await supabase.from("strategic_projects").insert({
        title: row.title,
        hole_or_area: row.hole_or_area,
        status: "Concept",
        strategic_rationale: row.notes,
        notes: row.source_excerpt,
        source_meeting_id: meetingId,
      });
      if (!error) {
        /* optional concept project row */
      }
    }
    concepts++;
    conceptTitles.push(row.title);
  }

  for (const row of session.actionItems.filter((r) => r.included)) {
    const owner = normalizeOwnerName(row.owner);
    const { data, error } = await supabase
      .from("action_items")
      .insert({
        title: row.title,
        owner,
        status: "Open",
        priority: row.priority,
        category: row.category,
        due_date: row.due_date,
        hole_or_area: row.hole_or_area,
        board_relevance: row.board_relevance,
        notes: row.notes,
        source_excerpt: row.source_excerpt,
        source_meeting_id: meetingId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    actions++;
    actionTitles.push(row.title);
    if (data?.id) {
      await recordDiscussionMention(supabase, {
        meetingId,
        entityType: "action_item",
        entityId: data.id,
        label: row.title,
        excerpt: row.source_excerpt,
        boardRelevant: row.board_relevance,
      });
    }
  }

  for (const row of session.institutionalDecisions.filter((r) => r.included)) {
    const { error } = await supabase.from("institutional_decisions").insert({
      title: row.title,
      decision_date: row.decision_date ?? session.meetingDate,
      category: row.category,
      rationale: row.rationale,
      source_excerpt: row.source_excerpt,
      governance_section_slug: row.governance_section_slug,
      source_meeting_id: meetingId,
    });
    if (error) throw new Error(error.message);
    decisions++;
    decisionTitles.push(row.title);
  }

  for (const row of session.treeTracking.filter((r) => r.included)) {
    const { error } = await supabase.from("tree_items").insert({
      title: row.title,
      hole_or_area: row.hole_or_area,
      rationale: row.rationale ?? row.source_excerpt,
      committee_status: "In Review",
      notes: row.source_excerpt,
    });
    if (error) throw new Error(error.message);
    trees++;
    await recordDiscussionMention(supabase, {
      meetingId,
      entityType: "tree_item",
      label: row.title,
      excerpt: row.source_excerpt,
    });
  }

  for (const row of session.capitalTracking.filter((r) => r.included)) {
    const { error } = await supabase.from("capital_items").insert({
      title: row.title,
      item_type: row.item_type,
      estimated_cost: row.estimated_cost,
      status: "Under Review",
      notes: row.source_excerpt,
    });
    if (error) throw new Error(error.message);
    capital++;
  }

  for (const row of session.memberFeedback.filter((r) => r.included)) {
    const { error } = await supabase.from("member_feedback").insert({
      topic: row.topic,
      feedback_text: row.feedback_text ?? row.source_excerpt,
      source: session.meetingTitle,
      status: "Open",
    });
    if (error) throw new Error(error.message);
    feedback++;
  }

  for (const row of session.meetingTopics.filter((r) => r.included)) {
    await upsertMeetingTopic(supabase, {
      meetingId,
      label: row.topic_label,
      holeNumber: row.hole_number,
      category: row.category,
      boardRelevant: row.board_relevant,
    });
    await supabase
      .from("meeting_topics")
      .update({ source_excerpt: row.source_excerpt })
      .eq("meeting_id", meetingId)
      .eq("topic_key", mentionKeyFromTitle(row.topic_label));
    topics++;
    topicLabels.push(row.topic_label);
  }

  for (const row of session.discussionMentions.filter((r) => r.included)) {
    await recordDiscussionMention(supabase, {
      meetingId,
      entityType: row.entity_type ?? "topic",
      label: row.mention_label,
      excerpt: row.source_excerpt,
      boardRelevant: row.board_relevant,
    });
    mentions++;
  }

  for (const row of session.governanceSnippets.filter((r) => r.included)) {
    const { data: existing } = await supabase
      .from("governance_sections")
      .select("id, body")
      .eq("slug", row.slug)
      .maybeSingle();
    if (existing && row.body_append) {
      const merged = [existing.body, row.body_append].filter(Boolean).join("\n\n");
      await supabase
        .from("governance_sections")
        .update({ body: merged })
        .eq("id", existing.id);
    }
    await supabase.from("governance_section_snapshots").insert({
      section_slug: row.slug,
      title: row.title,
      body_markdown: row.body_append ?? row.source_excerpt ?? "",
      generated_from: "transcript_import",
    });
    governance++;
  }

  return {
    meetingId,
    created: {
      actions,
      decisions,
      topics,
      mentions,
      governance,
      concepts,
      trees,
      capital,
      feedback,
    },
    actionTitles,
    decisionTitles,
    topicLabels,
    conceptTitles,
  };
}
