import { z } from "zod";

const confidence = z.number().min(0).max(1);

/** OpenAI strict JSON: no .optional() — use .nullable() only. */
const nullableStr = z.string().nullable();

function coerceNullableString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length ? s : null;
}

function coercePriority(v: unknown): "High" | "Medium" | "Low" {
  const s = String(v ?? "Medium").trim().toLowerCase();
  if (s.startsWith("h")) return "High";
  if (s.startsWith("l")) return "Low";
  return "Medium";
}

function coerceConfidence(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return 0.55;
  return Math.min(1, Math.max(0, n));
}

function coerceNullableNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[$,]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function coerceBool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (v === "true" || v === 1) return true;
  if (v === "false" || v === 0) return false;
  return Boolean(v);
}

export const importRecordKindSchema = z.enum([
  "action",
  "decision",
  "concept",
  "tree_tracking",
  "capital_tracking",
  "member_feedback",
]);

export const importActionSchema = z.object({
  clientKey: z.string(),
  title: z.string().min(1),
  owner: nullableStr,
  priority: z.enum(["High", "Medium", "Low"]),
  category: nullableStr,
  due_date: nullableStr,
  hole_or_area: nullableStr,
  board_relevance: z.boolean(),
  notes: nullableStr,
  source_excerpt: nullableStr,
  confidence: confidence,
});

export const importConceptSchema = z.object({
  clientKey: z.string(),
  title: z.string().min(1),
  hole_or_area: nullableStr,
  notes: nullableStr,
  source_excerpt: nullableStr,
  confidence: confidence,
});

export const importTreeTrackingSchema = z.object({
  clientKey: z.string(),
  title: z.string().min(1),
  hole_or_area: nullableStr,
  rationale: nullableStr,
  source_excerpt: nullableStr,
  confidence: confidence,
});

export const importCapitalTrackingSchema = z.object({
  clientKey: z.string(),
  title: z.string().min(1),
  item_type: nullableStr,
  estimated_cost: z.number().nullable(),
  source_excerpt: nullableStr,
  confidence: confidence,
});

export const importMemberFeedbackSchema = z.object({
  clientKey: z.string(),
  topic: z.string().min(1),
  feedback_text: nullableStr,
  source_excerpt: nullableStr,
  confidence: confidence,
});

export const importDecisionSchema = z.object({
  clientKey: z.string(),
  title: z.string().min(1),
  decision_date: nullableStr,
  category: nullableStr,
  rationale: nullableStr,
  source_excerpt: nullableStr,
  governance_section_slug: nullableStr,
  confidence: confidence,
});

export const importTopicSchema = z.object({
  clientKey: z.string(),
  topic_label: z.string().min(1),
  category: nullableStr,
  hole_number: z.number().nullable(),
  board_relevant: z.boolean(),
  source_excerpt: nullableStr,
  confidence: confidence,
});

export const importMentionSchema = z.object({
  clientKey: z.string(),
  mention_label: z.string().min(1),
  entity_type: nullableStr,
  source_excerpt: nullableStr,
  board_relevant: z.boolean(),
  confidence: confidence,
});

export const importPersonSchema = z.object({
  clientKey: z.string(),
  name_as_written: z.string().min(1),
  inferred_role: nullableStr,
  source_excerpt: nullableStr,
  confidence: confidence,
});

export const importGovernanceSnippetSchema = z.object({
  clientKey: z.string(),
  slug: z.string().min(1),
  title: z.string().min(1),
  body_append: nullableStr,
  source_excerpt: nullableStr,
  confidence: confidence,
});

/** Schema sent to OpenAI — no kind literals (array placement defines type). */
export const openaiTranscriptImportResultSchema = z.object({
  sourceSummary: z.string(),
  meetingSummary: z.string(),
  meetingDecisions: z.string(),
  actionItems: z.array(importActionSchema).max(12),
  planConcepts: z.array(importConceptSchema).max(25),
  treeTracking: z.array(importTreeTrackingSchema).max(8),
  capitalTracking: z.array(importCapitalTrackingSchema).max(8),
  memberFeedback: z.array(importMemberFeedbackSchema).max(10),
  institutionalDecisions: z.array(importDecisionSchema).max(12),
  meetingTopics: z.array(importTopicSchema).max(20),
  discussionMentions: z.array(importMentionSchema).max(25),
  detectedPeople: z.array(importPersonSchema).max(15),
  governanceSnippets: z.array(importGovernanceSnippetSchema).max(5),
  followUpsNeedingReview: z.array(z.string()).max(10),
});

export type OpenAITranscriptImportResult = z.infer<
  typeof openaiTranscriptImportResultSchema
>;

export type TranscriptImportResult = OpenAITranscriptImportResult & {
  actionItems: (OpenAITranscriptImportResult["actionItems"][0] & {
    kind: "action";
  })[];
  planConcepts: (OpenAITranscriptImportResult["planConcepts"][0] & {
    kind: "concept";
  })[];
  treeTracking: (OpenAITranscriptImportResult["treeTracking"][0] & {
    kind: "tree_tracking";
  })[];
  capitalTracking: (OpenAITranscriptImportResult["capitalTracking"][0] & {
    kind: "capital_tracking";
  })[];
  memberFeedback: (OpenAITranscriptImportResult["memberFeedback"][0] & {
    kind: "member_feedback";
  })[];
  institutionalDecisions: (OpenAITranscriptImportResult["institutionalDecisions"][0] & {
    kind: "decision";
  })[];
};

/** Lenient parse when OpenAI returns slightly invalid structured output. */
export function normalizeOpenAITranscriptImport(
  raw: unknown
): OpenAITranscriptImportResult | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;

  const str = (v: unknown, fallback = ""): string =>
    typeof v === "string" ? v : v == null ? fallback : String(v);

  const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

  const mapAction = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "a-unknown"),
      title: str(r.title, "Untitled action").slice(0, 500),
      owner: coerceNullableString(r.owner),
      priority: coercePriority(r.priority),
      category: coerceNullableString(r.category),
      due_date: coerceNullableString(r.due_date),
      hole_or_area: coerceNullableString(r.hole_or_area),
      board_relevance: coerceBool(r.board_relevance),
      notes: coerceNullableString(r.notes),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapConcept = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "c-unknown"),
      title: str(r.title, "Concept").slice(0, 500),
      hole_or_area: coerceNullableString(r.hole_or_area),
      notes: coerceNullableString(r.notes),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapTree = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "t-unknown"),
      title: str(r.title, "Tree item").slice(0, 500),
      hole_or_area: coerceNullableString(r.hole_or_area),
      rationale: coerceNullableString(r.rationale),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapCapital = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "cap-unknown"),
      title: str(r.title, "Capital item").slice(0, 500),
      item_type: coerceNullableString(r.item_type),
      estimated_cost: coerceNullableNumber(r.estimated_cost),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapFeedback = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "f-unknown"),
      topic: str(r.topic, "Member topic").slice(0, 500),
      feedback_text: coerceNullableString(r.feedback_text),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapDecision = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "d-unknown"),
      title: str(r.title, "Decision").slice(0, 500),
      decision_date: coerceNullableString(r.decision_date),
      category: coerceNullableString(r.category),
      rationale: coerceNullableString(r.rationale),
      source_excerpt: coerceNullableString(r.source_excerpt),
      governance_section_slug: coerceNullableString(r.governance_section_slug),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapTopic = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "topic-unknown"),
      topic_label: str(r.topic_label, "Topic").slice(0, 500),
      category: coerceNullableString(r.category),
      hole_number: coerceNullableNumber(r.hole_number),
      board_relevant: coerceBool(r.board_relevant),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapMention = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "m-unknown"),
      mention_label: str(r.mention_label, "Mention").slice(0, 500),
      entity_type: coerceNullableString(r.entity_type),
      source_excerpt: coerceNullableString(r.source_excerpt),
      board_relevant: coerceBool(r.board_relevant),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapPerson = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "p-unknown"),
      name_as_written: str(r.name_as_written, "Unknown").slice(0, 200),
      inferred_role: coerceNullableString(r.inferred_role),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const mapGov = (row: unknown) => {
    const r = row as Record<string, unknown>;
    return {
      clientKey: str(r.clientKey, "g-unknown"),
      slug: str(r.slug, "historical-decisions-rationale").slice(0, 120),
      title: str(r.title, "Governance note").slice(0, 500),
      body_append: coerceNullableString(r.body_append),
      source_excerpt: coerceNullableString(r.source_excerpt),
      confidence: coerceConfidence(r.confidence),
    };
  };

  const normalized = {
    sourceSummary: str(o.sourceSummary),
    meetingSummary: str(o.meetingSummary),
    meetingDecisions: str(o.meetingDecisions),
    actionItems: arr(o.actionItems).slice(0, 12).map(mapAction),
    planConcepts: arr(o.planConcepts).slice(0, 25).map(mapConcept),
    treeTracking: arr(o.treeTracking).slice(0, 8).map(mapTree),
    capitalTracking: arr(o.capitalTracking).slice(0, 8).map(mapCapital),
    memberFeedback: arr(o.memberFeedback).slice(0, 10).map(mapFeedback),
    institutionalDecisions: arr(o.institutionalDecisions).slice(0, 12).map(mapDecision),
    meetingTopics: arr(o.meetingTopics).slice(0, 20).map(mapTopic),
    discussionMentions: arr(o.discussionMentions).slice(0, 25).map(mapMention),
    detectedPeople: arr(o.detectedPeople).slice(0, 15).map(mapPerson),
    governanceSnippets: arr(o.governanceSnippets).slice(0, 5).map(mapGov),
    followUpsNeedingReview: arr(o.followUpsNeedingReview)
      .map((x) => str(x))
      .filter(Boolean)
      .slice(0, 10),
  };

  const checked = openaiTranscriptImportResultSchema.safeParse(normalized);
  return checked.success ? checked.data : null;
}

export function attachImportKinds(
  base: OpenAITranscriptImportResult
): TranscriptImportResult {
  return {
    ...base,
    actionItems: base.actionItems.map((a) => ({ ...a, kind: "action" as const })),
    planConcepts: base.planConcepts.map((c) => ({ ...c, kind: "concept" as const })),
    treeTracking: base.treeTracking.map((t) => ({
      ...t,
      kind: "tree_tracking" as const,
    })),
    capitalTracking: base.capitalTracking.map((c) => ({
      ...c,
      kind: "capital_tracking" as const,
    })),
    memberFeedback: base.memberFeedback.map((f) => ({
      ...f,
      kind: "member_feedback" as const,
    })),
    institutionalDecisions: base.institutionalDecisions.map((d) => ({
      ...d,
      kind: "decision" as const,
    })),
  };
}

/** @deprecated use openaiTranscriptImportResultSchema */
export const transcriptImportResultSchema = openaiTranscriptImportResultSchema;
