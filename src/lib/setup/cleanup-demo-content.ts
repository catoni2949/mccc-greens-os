import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEMO_COMMITTEE_MEMBER_NAMES,
  DEMO_MEETING_SIGNATURES,
  type DemoCleanupResult,
} from "@/lib/setup/demo-content";

export async function cleanupDemoMeetingContent(
  supabase: SupabaseClient
): Promise<DemoCleanupResult> {
  const meetingIds: string[] = [];

  for (const spec of DEMO_MEETING_SIGNATURES) {
    const { data, error } = await supabase
      .from("meetings")
      .select("id")
      .eq("title", spec.title)
      .eq("meeting_date", spec.meeting_date);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) {
      if (row.id) meetingIds.push(row.id);
    }
  }

  const result: DemoCleanupResult = {
    meetingIds,
    deleted: {
      meetings: 0,
      actionItems: 0,
      institutionalDecisions: 0,
      files: 0,
      meetingTopics: 0,
      discussionMentions: 0,
      committeeMembers: 0,
    },
  };

  const { data: deletedCommittee, error: committeeErr } = await supabase
    .from("committee_members")
    .delete()
    .in("full_name", [
      ...DEMO_COMMITTEE_MEMBER_NAMES,
      "Dwayne",
      "Stacey",
    ])
    .select("id");
  if (committeeErr) throw new Error(committeeErr.message);
  result.deleted.committeeMembers = deletedCommittee?.length ?? 0;

  if (!meetingIds.length) return result;

  const { count: topicsBefore } = await supabase
    .from("meeting_topics")
    .select("id", { count: "exact", head: true })
    .in("meeting_id", meetingIds);

  const { count: mentionsBefore } = await supabase
    .from("discussion_mentions")
    .select("id", { count: "exact", head: true })
    .in("meeting_id", meetingIds);

  const { data: deletedActions, error: actionsErr } = await supabase
    .from("action_items")
    .delete()
    .in("source_meeting_id", meetingIds)
    .select("id");
  if (actionsErr) throw new Error(actionsErr.message);
  result.deleted.actionItems = deletedActions?.length ?? 0;

  const { data: deletedDecisions, error: decisionsErr } = await supabase
    .from("institutional_decisions")
    .delete()
    .in("source_meeting_id", meetingIds)
    .select("id");
  if (decisionsErr) throw new Error(decisionsErr.message);
  result.deleted.institutionalDecisions = deletedDecisions?.length ?? 0;

  const { data: deletedFiles, error: filesErr } = await supabase
    .from("files")
    .delete()
    .eq("linked_type", "meeting")
    .in("linked_id", meetingIds)
    .select("id");
  if (filesErr) throw new Error(filesErr.message);
  result.deleted.files = deletedFiles?.length ?? 0;

  const { data: deletedMeetings, error: meetingsErr } = await supabase
    .from("meetings")
    .delete()
    .in("id", meetingIds)
    .select("id");
  if (meetingsErr) throw new Error(meetingsErr.message);
  result.deleted.meetings = deletedMeetings?.length ?? 0;
  result.deleted.meetingTopics = topicsBefore ?? 0;
  result.deleted.discussionMentions = mentionsBefore ?? 0;

  return result;
}
