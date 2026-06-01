import type { ImportSourceType } from "@/lib/import/transcript-import-openai";
import type { TranscriptImportResult } from "@/lib/import/transcript-import-schema";
import type { NormalizedPerson } from "@/lib/import/person-normalization";

export const IMPORT_SESSION_KEY = "mccc_transcript_import_v2";
export const IMPORT_COMPLETE_KEY = "mccc_transcript_import_complete_v1";

export type ReviewRowBase = {
  clientKey: string;
  included: boolean;
};

export type ImportReviewSession = {
  extractedAt: string;
  sourceType: ImportSourceType;
  meetingTitle: string;
  meetingDate: string | null;
  attendees: string | null;
  rawText: string;
  existingMeetingId: string | null;
  extraction: TranscriptImportResult;
  normalizedPeople: (NormalizedPerson & { clientKey: string })[];
  actionItems: (ReviewRowBase & TranscriptImportResult["actionItems"][0])[];
  planConcepts: (ReviewRowBase & TranscriptImportResult["planConcepts"][0])[];
  treeTracking: (ReviewRowBase & TranscriptImportResult["treeTracking"][0])[];
  capitalTracking: (ReviewRowBase & TranscriptImportResult["capitalTracking"][0])[];
  memberFeedback: (ReviewRowBase & TranscriptImportResult["memberFeedback"][0])[];
  institutionalDecisions: (ReviewRowBase &
    TranscriptImportResult["institutionalDecisions"][0])[];
  meetingTopics: (ReviewRowBase & TranscriptImportResult["meetingTopics"][0])[];
  discussionMentions: (ReviewRowBase &
    TranscriptImportResult["discussionMentions"][0])[];
  governanceSnippets: (ReviewRowBase &
    TranscriptImportResult["governanceSnippets"][0])[];
  meetingSummary: string;
  meetingDecisions: string;
};

export type ImportCompletePayload = {
  meetingId: string;
  meetingTitle: string;
  newActions: string[];
  newDecisions: string[];
  newTopics: string[];
  conceptsCaptured: string[];
  followUps: string[];
  needsReview: string[];
  governanceUpdated: string[];
};
