import type { ImportReviewSession } from "@/lib/import/import-session-types";

/** Ensure review UI always receives complete arrays (sessionStorage / API). */
export function normalizeImportReviewSession(
  raw: ImportReviewSession
): ImportReviewSession {
  return {
    ...raw,
    meetingSummary: raw.meetingSummary ?? raw.extraction?.meetingSummary ?? "",
    meetingDecisions:
      raw.meetingDecisions ?? raw.extraction?.meetingDecisions ?? "",
    normalizedPeople: raw.normalizedPeople ?? [],
    actionItems: raw.actionItems ?? [],
    planConcepts: raw.planConcepts ?? [],
    treeTracking: raw.treeTracking ?? [],
    capitalTracking: raw.capitalTracking ?? [],
    memberFeedback: raw.memberFeedback ?? [],
    institutionalDecisions: raw.institutionalDecisions ?? [],
    meetingTopics: raw.meetingTopics ?? [],
    discussionMentions: raw.discussionMentions ?? [],
    governanceSnippets: raw.governanceSnippets ?? [],
    extraction: raw.extraction ?? {
      sourceSummary: "",
      meetingSummary: raw.meetingSummary ?? "",
      meetingDecisions: raw.meetingDecisions ?? "",
      actionItems: [],
      planConcepts: [],
      treeTracking: [],
      capitalTracking: [],
      memberFeedback: [],
      institutionalDecisions: [],
      meetingTopics: [],
      discussionMentions: [],
      detectedPeople: [],
      governanceSnippets: [],
      followUpsNeedingReview: [],
    },
  };
}
