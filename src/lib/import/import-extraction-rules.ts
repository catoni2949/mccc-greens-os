import type { TranscriptImportResult } from "@/lib/import/transcript-import-schema";

/** Institutional timeline — lower confidence when extracted dates conflict. */
const TIMELINE_CONFLICT_PATTERNS = [
  /\b(february|feb)\b.*\b(board|review)\b/i,
  /\bboard\b.*\b(february|feb)\b/i,
  /\b(strategic plan).*(february|feb|winter)\b/i,
];

const DECISION_STRONG_VERBS =
  /\b(agreed|decided|approved|vote|voted|scheduled|schedule|present|presentation|remove from document|motion|carried|resolved)\b/i;

const ACTION_TASK_SIGNAL =
  /\b(follow up|follow-up|confirm|send|schedule|prepare|review|submit|contact|coordinate|visit|permit|board approval|document|edit|draft|due|by next|assign|owner|will take|take the action|action item)\b/i;

export function hasClearActionSignal(item: {
  title: string;
  owner: string | null;
  due_date: string | null;
  notes: string | null;
}): boolean {
  if (item.owner?.trim()) return true;
  if (item.due_date?.trim()) return true;
  const blob = [item.title, item.notes].filter(Boolean).join(" ");
  return ACTION_TASK_SIGNAL.test(blob);
}

export function passesDecisionLanguageGate(item: {
  title: string;
  rationale: string | null;
  source_excerpt: string | null;
}): boolean {
  const blob = [item.title, item.rationale, item.source_excerpt]
    .filter(Boolean)
    .join(" ");
  return DECISION_STRONG_VERBS.test(blob);
}

export function applyTimelineConfidenceAdjustments(
  result: TranscriptImportResult
): TranscriptImportResult {
  const adjust = (confidence: number, text: string) => {
    let c = confidence;
    for (const re of TIMELINE_CONFLICT_PATTERNS) {
      if (re.test(text)) c = Math.min(c, 0.62);
    }
    if (/\b20(2[0-5]|26)\b.*\b(member approval|annual meeting)\b/i.test(text)) {
      c = Math.min(c, 0.65);
    }
    if (/\bfebruary\b/i.test(text) && /\bstrategic\b/i.test(text)) {
      c = Math.min(c, 0.6);
    }
    return c;
  };

  return {
    ...result,
    actionItems: result.actionItems.map((a) => ({
      ...a,
      kind: "action" as const,
      confidence: adjust(
        a.confidence,
        [a.title, a.notes, a.source_excerpt].filter(Boolean).join(" ")
      ),
    })),
    institutionalDecisions: result.institutionalDecisions.map((d) => ({
      ...d,
      kind: "decision" as const,
      confidence: adjust(
        d.confidence,
        [d.title, d.rationale, d.source_excerpt, d.decision_date].filter(Boolean).join(" ")
      ),
    })),
    planConcepts: result.planConcepts.map((p) => ({
      ...p,
      kind: "concept" as const,
      confidence: adjust(
        p.confidence,
        [p.title, p.notes, p.source_excerpt].filter(Boolean).join(" ")
      ),
    })),
  };
}

export function defaultIncludedForReview(
  kind:
    | "action"
    | "decision"
    | "concept"
    | "tree_tracking"
    | "capital_tracking"
    | "member_feedback"
    | "topic"
    | "mention"
    | "governance",
  item: { confidence: number } & Record<string, unknown>
): boolean {
  switch (kind) {
    case "concept":
    case "topic":
    case "mention":
      return item.confidence >= 0.55;
    case "action":
      return (
        item.confidence >= 0.8 &&
        hasClearActionSignal(
          item as unknown as {
            title: string;
            owner: string | null;
            due_date: string | null;
            notes: string | null;
          }
        )
      );
    case "decision":
      return (
        item.confidence >= 0.72 &&
        passesDecisionLanguageGate(
          item as unknown as {
            title: string;
            rationale: string | null;
            source_excerpt: string | null;
          }
        )
      );
    case "tree_tracking":
    case "capital_tracking":
      return item.confidence >= 0.75;
    case "member_feedback":
      return item.confidence >= 0.7;
    case "governance":
      return item.confidence >= 0.78;
    default:
      return false;
  }
}

export const KNOWN_TIMELINE_CONTEXT = `
Known Mill Creek Country Club timeline (use to sanity-check dates; lower confidence if source contradicts):
- Strategic plan Board review: likely August/September (not February).
- Member approval target: 2027 annual meeting.
- Mike Zehr: secretary/minutes (not chair).
`.trim();
