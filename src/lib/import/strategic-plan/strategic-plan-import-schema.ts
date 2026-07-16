import { z } from "zod";

export const STRATEGIC_PLAN_AREAS = [
  "tee_complex",
  "fairway_complex",
  "green_complex",
  "tree_management",
  "cart_path",
  "rough_area",
  "general",
] as const;

export const strategicPlanAreaSchema = z.enum(STRATEGIC_PLAN_AREAS);

const nullableText = z
  .union([z.string(), z.null()])
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  });

/** Strict schema sent to OpenAI. Every property is required; nullable means unsupported. */
export const strategicPlanOpenAIResultSchema = z.object({
  recommendations: z
    .array(
      z.object({
        hole_number: z.number().int().min(1).max(18),
        area: strategicPlanAreaSchema,
        recommendation_text: z.string().min(1),
        rationale: z.string().nullable(),
        source_excerpt: z.string().min(1),
      })
    )
    .max(300),
});

export const strategicPlanReviewRowSchema = z.object({
  clientKey: z.string().min(1),
  included: z.boolean(),
  hole_number: z.number().int().min(1).max(18),
  area: strategicPlanAreaSchema,
  recommendation_text: z.string().trim().min(1),
  rationale: nullableText,
  source_excerpt: nullableText,
  grounding: z.enum(["verified", "questionable"]),
  /** Soft QA flags such as likely_merged:* — does not block apply. */
  validation_flags: z.array(z.string()).default([]),
});

export const strategicPlanReviewSessionSchema = z.object({
  documentId: z.string().uuid(),
  importBatchId: z.string().uuid(),
  documentTitle: z.string().min(1),
  sourceFilename: z.string().min(1),
  extractedAt: z.string().datetime(),
  recommendations: z.array(strategicPlanReviewRowSchema).max(500),
});

export type StrategicPlanArea = z.infer<typeof strategicPlanAreaSchema>;
export type StrategicPlanReviewRow = z.infer<
  typeof strategicPlanReviewRowSchema
>;
export type StrategicPlanReviewSession = z.infer<
  typeof strategicPlanReviewSessionSchema
>;

export const STRATEGIC_PLAN_REVIEW_SESSION_KEY =
  "mccc_strategic_plan_import_v1";

function normalizeGroundingText(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en-US");
}

function normalizeGroundingWords(value: string): string {
  return normalizeGroundingText(value)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sourceExcerptGrounding(
  sourceText: string,
  excerpt: string | null
): "verified" | "questionable" {
  if (!excerpt?.trim()) return "questionable";
  const source = normalizeGroundingText(sourceText);
  const candidate = normalizeGroundingText(excerpt);
  if (candidate.length >= 12 && source.includes(candidate)) return "verified";

  const sourceWords = normalizeGroundingWords(sourceText);
  const excerptWords = normalizeGroundingWords(excerpt);
  if (
    excerptWords.split(" ").length >= 5 &&
    sourceWords.includes(excerptWords)
  ) {
    return "verified";
  }
  return "questionable";
}

export function canFinalizeStrategicPlanDocument(input: {
  document_status: string;
  import_review_stage: string;
}): boolean {
  return (
    ["draft", "under_review", "revised"].includes(input.document_status) &&
    ["structured_extracted", "in_review", "partially_approved"].includes(
      input.import_review_stage
    )
  );
}

export function isNoOpStrategicPlanRecommendation(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  return (
    /^nothing\b/.test(normalized) ||
    /^no recommendation/.test(normalized) ||
    /^none at this time/.test(normalized) ||
    normalized.includes("nothing recommended") ||
    normalized.includes("nothing at this time")
  );
}
