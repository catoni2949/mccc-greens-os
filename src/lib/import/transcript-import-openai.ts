import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { EXTRACTION_MODEL } from "@/lib/meeting-extraction-openai";
import {
  attachImportKinds,
  normalizeOpenAITranscriptImport,
  openaiTranscriptImportResultSchema,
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

CLASSIFICATION — place each record in exactly one array (never duplicate the same idea as both action and concept):

1. actionItems — ONLY when the transcript clearly assigns a next step:
   owner, deadline, OR explicit task verbs: follow up, schedule, review, vote, document edit, site visit, submit, contact, prepare, permit, board approval pursuit.
   NOT for brainstorming, design preferences, or "we could consider."

2. planConcepts — hole-by-hole design ideas, master plan discussion, planning preferences, options under study, Ted Robinson/restoration ideas WITHOUT assigned work. Default here for "what if" and agronomic ideas.

3. institutionalDecisions — ONLY with strong decision language in source_excerpt:
   agreed, decided, approved, remove from document, schedule (as committee decision), present, vote, motion carried, resolved.
   Do NOT treat planning discussion as decisions.

4. treeTracking — ONLY when a specific tree/removal/corridor is proposed FOR TRACKING (committee or board path). NOT an action unless someone is assigned to pursue permit/board approval/removal — then use actionItems instead.

5. capitalTracking — ONLY when budget, purchase, capital review, or equipment funding is explicit.

6. memberFeedback — member-facing concerns, complaints, education needs.

Limits: max 12 actions, 25 concepts. Prefer fewer, accurate records.
Every record needs source_excerpt (verbatim quote, 1-3 sentences).
confidence >= 0.55 to include; use LOW confidence (0.55-0.65) when uncertain or timeline seems wrong.
priority on actions must be exactly High, Medium, or Low.

${KNOWN_TIMELINE_CONTEXT}

Person rules (no invented surnames):
${PEOPLE_RULES}

Do NOT put planning concepts in actionItems.
meetingTopics: agenda themes discussed.
discussionMentions: notable subjects for memory (not tasks).
governanceSnippets: rare policy norms worth Bible append (use existing Bible slugs when obvious).`;

export type ImportSourceType = "transcript" | "email" | "notes";

function parseOpenAIImportMessage(
  message: OpenAI.Chat.Completions.ChatCompletionMessage
): TranscriptImportResult {
  const parsedPayload = (message as { parsed?: unknown }).parsed;
  if (parsedPayload) {
    const normalized =
      normalizeOpenAITranscriptImport(parsedPayload) ??
      (openaiTranscriptImportResultSchema.safeParse(parsedPayload).success
        ? (parsedPayload as Parameters<typeof attachImportKinds>[0])
        : null);
    if (normalized) return attachImportKinds(normalized);
  }

  const raw = message.content;
  if (raw) {
    try {
      const json = JSON.parse(raw) as unknown;
      const normalized = normalizeOpenAITranscriptImport(json);
      if (normalized) return attachImportKinds(normalized);
    } catch {
      /* fall through */
    }
  }

  const refusal = message.refusal?.trim();
  throw new Error(
    refusal ||
      "OpenAI returned no valid structured import (schema validation failed). Try again or shorten the source text."
  );
}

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
  let completion: OpenAI.Chat.Completions.ChatCompletion;
  try {
    completion = await client.chat.completions.parse({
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
        openaiTranscriptImportResultSchema,
        "transcript_import"
      ),
      temperature: 0.15,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/invalid.*schema|response_format|json_schema/i.test(msg)) {
      throw new Error(
        `Transcript extraction schema rejected by API: ${msg.slice(0, 200)}`
      );
    }
    throw e;
  }

  const message = completion.choices[0]?.message;
  if (!message) {
    throw new Error("OpenAI returned no message");
  }

  const parsed = parseOpenAIImportMessage(message);

  const min = 0.55;
  const f = <T extends { confidence: number }>(arr: T[]) =>
    arr.filter((x) => x.confidence >= min);

  const base: TranscriptImportResult = {
    sourceSummary: parsed.sourceSummary.trim(),
    meetingSummary: parsed.meetingSummary.trim(),
    meetingDecisions: parsed.meetingDecisions.trim(),
    actionItems: f(parsed.actionItems).filter((a) => hasClearActionSignal(a)),
    planConcepts: f(parsed.planConcepts),
    treeTracking: f(parsed.treeTracking),
    capitalTracking: f(parsed.capitalTracking),
    memberFeedback: f(parsed.memberFeedback),
    institutionalDecisions: f(parsed.institutionalDecisions),
    meetingTopics: f(parsed.meetingTopics),
    discussionMentions: f(parsed.discussionMentions),
    detectedPeople: f(parsed.detectedPeople),
    governanceSnippets: f(parsed.governanceSnippets),
    followUpsNeedingReview: parsed.followUpsNeedingReview ?? [],
  };

  return applyTimelineConfidenceAdjustments(base);
}
