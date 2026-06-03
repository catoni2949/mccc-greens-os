import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  extractTranscriptImportOpenAI,
  type ImportSourceType,
} from "@/lib/import/transcript-import-openai";
import { normalizePerson } from "@/lib/import/person-normalization";
import { defaultIncludedForReview } from "@/lib/import/import-extraction-rules";
import type { ImportReviewSession } from "@/lib/import/import-session-types";
import { normalizeImportReviewSession } from "@/lib/import/normalize-review-session";
import { TRANSCRIPT_IMPORT_MAX_CHARS } from "@/lib/import/transcript-import-limits";

/** Request body limit — strategic planning transcripts can exceed 100k chars. OpenAI truncation is separate. */

const nullableString = z
  .union([z.string(), z.null()])
  .transform((v) => (v === "" ? null : v));

const bodySchema = z.object({
  meetingTitle: z.string().min(1),
  meetingDate: nullableString.optional(),
  sourceType: z.enum(["transcript", "email", "notes"]),
  attendees: nullableString.optional(),
  text: z.string().min(50).max(TRANSCRIPT_IMPORT_MAX_CHARS),
  existingMeetingId: z.string().uuid().nullish(),
});

function importExtractValidationError(body: unknown, flatten: z.ZodFlattenedError<unknown>): string {
  const fieldErrors = flatten.fieldErrors as Record<string, string[] | undefined>;
  const text =
    body && typeof body === "object" && "text" in body && typeof (body as { text: unknown }).text === "string"
      ? (body as { text: string }).text
      : "";
  const len = text.length;
  if (len > TRANSCRIPT_IMPORT_MAX_CHARS) {
    return `Transcript is too long for current importer limit: ${len.toLocaleString()} chars. Limit: ${TRANSCRIPT_IMPORT_MAX_CHARS.toLocaleString()} chars.`;
  }
  if (fieldErrors.text?.length && len > 0 && len < 50) {
    return `Transcript is too short (${len} chars). Paste at least 50 characters.`;
  }
  return "Invalid request";
}

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY?.trim()) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY is required for transcript import" },
      { status: 503 }
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    const details = parsed.error.flatten();
    return NextResponse.json(
      {
        error: importExtractValidationError(body, details),
        details,
      },
      { status: 400 }
    );
  }

  const {
    meetingTitle,
    meetingDate,
    sourceType,
    attendees,
    text,
    existingMeetingId,
  } = parsed.data;

  try {
    const extraction = await extractTranscriptImportOpenAI(
      sourceType as ImportSourceType,
      text.trim(),
      {
        meetingTitle,
        meetingDate: meetingDate ?? null,
        attendees: attendees ?? null,
      }
    );

    const wrap = <T extends { clientKey: string; confidence: number }>(
      items: T[],
      kind: Parameters<typeof defaultIncludedForReview>[0]
    ) =>
      items.map((item) => ({
        ...item,
        included: defaultIncludedForReview(kind, item),
      }));

    const normalizedPeople = extraction.detectedPeople.map((p) => ({
      clientKey: p.clientKey,
      ...normalizePerson(p.name_as_written),
    }));

    const session: ImportReviewSession = normalizeImportReviewSession({
      extractedAt: new Date().toISOString(),
      sourceType: sourceType as ImportSourceType,
      meetingTitle,
      meetingDate: meetingDate ?? null,
      attendees: attendees ?? null,
      rawText: text.trim(),
      existingMeetingId: existingMeetingId ?? null,
      extraction,
      normalizedPeople,
      meetingSummary: extraction.meetingSummary,
      meetingDecisions: extraction.meetingDecisions,
      actionItems: wrap(extraction.actionItems, "action"),
      planConcepts: wrap(extraction.planConcepts, "concept"),
      treeTracking: wrap(extraction.treeTracking, "tree_tracking"),
      capitalTracking: wrap(extraction.capitalTracking, "capital_tracking"),
      memberFeedback: wrap(extraction.memberFeedback, "member_feedback"),
      institutionalDecisions: wrap(extraction.institutionalDecisions, "decision"),
      meetingTopics: wrap(extraction.meetingTopics, "topic"),
      discussionMentions: wrap(extraction.discussionMentions, "mention"),
      governanceSnippets: wrap(extraction.governanceSnippets, "governance"),
    });

    return NextResponse.json(session);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Extraction failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
