import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { EXTRACTION_MODEL } from "@/lib/meeting-extraction-openai";
import {
  transcriptImportResultSchema,
  type TranscriptImportResult,
} from "@/lib/import/transcript-import-schema";
import { KNOWN_COMMITTEE_PEOPLE } from "@/lib/import/person-normalization";
import {
  applyTimelineConfidenceAdjustments,
  hasClearActionSignal,
  KNOWN_TIMELINE_CONTEXT,
} from "@/lib/import/import-extraction-rules";

const PEOPLE_RULES = KNOWN_COMMITTEE_PEOPLE.map(
  (p) => `${p.canonicalName} = ${p.role} (aliases: ${p.aliases.join(", ")})`
).join("\n");

const SYSTEM = `You extract Greens Committee intelligence from Mill Creek Country Club source text.

CLASSIFICATION — every record must use the correct bucket (never duplicate the same idea as both action and concept):

1. actionItems (kind: action) — ONLY when the transcript clearly assigns a next step:
   owner, deadline, OR explicit task verbs: follow up, schedule, review, vote, document edit, site visit, submit, contact, prepare, permit, board approval pursuit.
   NOT for brainstorming, design preferences, or "we could consider."

2. planConcepts (kind: concept) — hole-by-hole design ideas, master plan discussion, planning preferences, options under study, Ted Robinson/restoration ideas WITHOUT assigned work. Default here for "what if" and agronomic ideas.

3. institutionalDecisions (kind: decision) — ONLY with strong decision language in source_excerpt:
   agreed, decided, approved, remove from document, schedule (as committee decision), present, vote, motion carried, resolved.
   Do NOT treat planning discussion as decisions.

4. treeTracking — ONLY when a specific tree/removal/corridor is proposed FOR TRACKING (committee or board path). NOT an action unless someone is assigned to pursue permit/board approval/removal — then use actionItems instead.

5. capitalTracking — ONLY when budget, purchase, capital review, or equipment funding is explicit.

6. memberFeedback — member-facing concerns, complaints, education needs.

Limits: max 12 actions, 25 concepts. Prefer fewer, accurate records.
Every record needs source_excerpt (verbatim quote, 1-3 sentences).
confidence >= 0.55 to include; use LOW confidence (0.55-0.65) when uncertain or timeline seems wrong.

${KNOWN_TIMELINE_CONTEXT}

Person rules (no invented surnames):
${PEOPLE_RULES}

Do NOT put planning concepts in actionItems.
meetingTopics: agenda themes discussed.
discussionMentions: notable subjects for memory (not tasks).
governanceSnippets: rare policy norms worth Bible append.`;

export type ImportSourceType = "transcript" | "email" | "notes";

export async function extractTranscriptImportOpenAI(
  sourceType: ImportSourceType,
  text: string,
  context: {
    meetingTitle: string;
    meetingDate: string | null;
    attendees: string | null;
  }
): Promise<TranscriptImportResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");

  const client = new OpenAI({ apiKey });
  const completion = await client.chat.completions.parse({
    model: EXTRACTION_MODEL,
    messages: [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: `Source type: ${sourceType}
Meeting title: ${context.meetingTitle}
Meeting date: ${context.meetingDate ?? "unknown"}
Attendees: ${context.attendees ?? "not provided"}

Extract with strict classification. Return JSON.

Source:
---
${text}
---`,
      },
    ],
    response_format: zodResponseFormat(
      transcriptImportResultSchema,
      "transcript_import"
    ),
    temperature: 0.15,
  });

  const parsed = completion.choices[0]?.message?.parsed;
  if (!parsed) throw new Error("OpenAI returned no parsed import");

  const min = 0.55;
  const f = <T extends { confidence: number }>(arr: T[]) =>
    arr.filter((x) => x.confidence >= min);

  const base: TranscriptImportResult = {
    sourceSummary: parsed.sourceSummary.trim(),
    meetingSummary: parsed.meetingSummary.trim(),
    meetingDecisions: parsed.meetingDecisions.trim(),
    actionItems: f(parsed.actionItems).filter((a) =>
      hasClearActionSignal(a)
    ),
    planConcepts: f(parsed.planConcepts),
    treeTracking: f(parsed.treeTracking),
    capitalTracking: f(parsed.capitalTracking),
    memberFeedback: f(parsed.memberFeedback),
    institutionalDecisions: f(parsed.institutionalDecisions),
    meetingTopics: f(parsed.meetingTopics),
    discussionMentions: f(parsed.discussionMentions),
    detectedPeople: f(parsed.detectedPeople),
    governanceSnippets: f(parsed.governanceSnippets),
    followUpsNeedingReview: parsed.followUpsNeedingReview,
  };

  return applyTimelineConfidenceAdjustments(base);
}
