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

const MAX_CHARS = 120_000;

const nullableString = z
  .union([z.string(), z.null()])
  .transform((v) => (v === "" ? null : v));

const bodySchema = z.object({
  meetingTitle: z.string().min(1),
  meetingDate: nullableString.optional(),
  sourceType: z.enum(["transcript", "email", "notes"]),
  attendees: nullableString.optional(),
  text: z.string().min(50).max(MAX_CHARS),
  existingMeetingId: z.string().uuid().nullish(),
});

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

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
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
