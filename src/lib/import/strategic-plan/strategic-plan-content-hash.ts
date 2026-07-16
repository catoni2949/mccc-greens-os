import { createHash } from "node:crypto";
import type {
  StrategicPlanArea,
  StrategicPlanReviewRow,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";

function normalizeHashText(value: string | null): string {
  return (value ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase("en-US");
}

export function strategicPlanRecommendationContentHash(input: {
  hole_number: number;
  area: StrategicPlanArea;
  recommendation_text: string;
  rationale: string | null;
  source_excerpt: string | null;
}): string {
  const canonical = JSON.stringify([
    input.hole_number,
    input.area,
    normalizeHashText(input.recommendation_text),
    normalizeHashText(input.rationale),
    normalizeHashText(input.source_excerpt),
  ]);
  return createHash("sha256").update(canonical).digest("hex");
}

export function prepareIncludedRecommendations(
  rows: StrategicPlanReviewRow[]
): Array<
  StrategicPlanReviewRow & { source_order: number; content_hash: string }
> {
  const included = rows.filter((row) => row.included);
  const prepared = included.map((row, source_order) => ({
    ...row,
    rationale: row.rationale?.trim() || null,
    source_excerpt: row.source_excerpt?.trim() || null,
    recommendation_text: row.recommendation_text.trim(),
    source_order,
    content_hash: strategicPlanRecommendationContentHash(row),
  }));
  const seen = new Set<string>();
  for (const row of prepared) {
    if (seen.has(row.content_hash)) {
      throw new Error(
        "Two included recommendations have identical normalized content. Edit or remove the duplicate before importing."
      );
    }
    seen.add(row.content_hash);
  }
  return prepared;
}
