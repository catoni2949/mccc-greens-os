import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyTranscriptImport } from "@/lib/import/apply-transcript-import";
import { runTargetedGovernanceSynthesis } from "@/lib/governance/auto-synthesis";
import type {
  ImportCompletePayload,
  ImportReviewSession,
} from "@/lib/import/import-session-types";

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const session = (await request.json()) as ImportReviewSession;

  try {
    const result = await applyTranscriptImport(supabase, session);

    const synthesis = await runTargetedGovernanceSynthesis(supabase, {
      source: "meeting_extract",
      text: session.rawText,
      actionTitles: result.actionTitles,
      hasBoardRelevance: session.actionItems.some(
        (a) => a.included && a.board_relevance
      ),
      hasTranscript: true,
    });

    const complete: ImportCompletePayload = {
      meetingId: result.meetingId,
      meetingTitle: session.meetingTitle,
      newActions: result.actionTitles,
      newDecisions: result.decisionTitles,
      newTopics: result.topicLabels,
      conceptsCaptured: result.conceptTitles,
      followUps: session.extraction.followUpsNeedingReview,
      needsReview: session.actionItems
        .filter((a) => a.included && a.confidence < 0.75)
        .map((a) => a.title),
      governanceUpdated: synthesis.sectionTitles,
    };

    return NextResponse.json({ ok: true, ...result, complete });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Import failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
