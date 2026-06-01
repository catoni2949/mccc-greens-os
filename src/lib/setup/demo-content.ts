/**
 * Legacy demo rows from the old supabase/seed.sql (removed).
 * Cleanup matches title AND meeting_date so similarly titled imports are not removed.
 */
export const DEMO_MEETING_SIGNATURES = [
  { title: "March Greens Committee", meeting_date: "2025-03-12" },
  { title: "April Strategic Planning", meeting_date: "2025-04-08" },
  { title: "May Superintendent Sync", meeting_date: "2025-05-06" },
] as const;

/** Legacy fake names from old supabase/seed.sql committee block. */
export const DEMO_COMMITTEE_MEMBER_NAMES = [
  "Dwayne Carter",
  "Mike Sullivan",
  "Ryan Mitchell",
  "Stacey Nguyen",
] as const;

export type DemoCleanupResult = {
  meetingIds: string[];
  deleted: {
    meetings: number;
    actionItems: number;
    institutionalDecisions: number;
    files: number;
    meetingTopics: number;
    discussionMentions: number;
    committeeMembers: number;
  };
};
