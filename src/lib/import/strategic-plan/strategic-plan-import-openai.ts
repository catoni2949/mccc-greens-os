import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { EXTRACTION_MODEL } from "@/lib/meeting-extraction-openai";
import {
  sourceExcerptGrounding,
  strategicPlanOpenAIResultSchema,
  isNoOpStrategicPlanRecommendation,
  type StrategicPlanReviewRow,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";
import {
  applyLikelyMergedValidation,
  formatStrategicPlanSegmentsForExtraction,
  segmentStrategicPlanSource,
  type StrategicPlanHoleSegment,
} from "@/lib/import/strategic-plan/strategic-plan-segment";

const SYSTEM = `Extract hole-by-hole golf course recommendations from a Strategic Plan.

The source text has already been deterministically segmented by hole number and area.
Return recommendations in the same global order as the numbered bullets in the supplied segments.

Each recommendation must identify one hole from 1 through 18 and exactly one area:
tee_complex, fairway_complex, green_complex, tree_management, cart_path, rough_area, or general.

Rules:
- Return exactly one recommendation row for each distinct actionable source bullet.
- Never summarize a list of multiple recommended actions into one row.
- Do not convert an entire area section into a single recommendation.
- Do not combine separate tree removals, bunker work, mowing changes, grading work, cart-path work, or tee changes into one recommendation merely because they share an area.
- Preserve the source's level of granularity. A row may contain multiple clauses only when they describe one inseparable action.
- Preserve tree recommendations individually when they concern different trees, locations, or actions.
- recommendation_text must faithfully restate one actionable recommendation explicitly present in the source bullet.
- rationale must be null unless the source directly supports the reason. Never invent or infer agronomic, financial, strategic, or design rationale.
- source_excerpt must be a short verbatim quote from that same source bullet.
- Do not extract or invent priority, cost, implementation status, implementation notes, scheduling, or project status.
- Do not convert general observations into recommendations.
- Do not duplicate the same recommendation.
- Exclude standalone no-op statements such as "Nothing recommended at this time", "Nothing at this time", or equivalent statements that no work is proposed.
- Prefer one-to-one fidelity to the numbered bullets over compression.`;

const HOLE_CHUNK_SIZE = 3;

export type StrategicPlanExtractionMetrics = {
  segmentedHoleCount: number;
  actionableBulletEstimate: number;
  rawModelCount: number;
  noopExcluded: number;
  likelyMergedCount: number;
};

function chunkHoles(
  holes: StrategicPlanHoleSegment[],
  size: number
): StrategicPlanHoleSegment[][] {
  const populated = holes.filter((hole) => hole.rawText.trim().length > 0);
  const chunks: StrategicPlanHoleSegment[][] = [];
  for (let i = 0; i < populated.length; i += size) {
    chunks.push(populated.slice(i, i + size));
  }
  return chunks;
}

async function extractChunk(
  client: OpenAI,
  sourceText: string,
  holes: StrategicPlanHoleSegment[]
): Promise<StrategicPlanReviewRow[]> {
  const segmented = formatStrategicPlanSegmentsForExtraction(holes);
  const holeList = holes.map((h) => h.hole_number).join(", ");
  const completion = await client.chat.completions.parse({
    model: EXTRACTION_MODEL,
    messages: [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: `Extract one recommendation row per numbered actionable bullet for holes ${holeList}.

Use only the segmented bullets below. Do not merge bullets.

---
${segmented}
---`,
      },
    ],
    response_format: zodResponseFormat(
      strategicPlanOpenAIResultSchema,
      "strategic_plan_recommendations"
    ),
    temperature: 0.1,
  });

  const message = completion.choices[0]?.message;
  const parsed = message?.parsed;
  if (!parsed) {
    throw new Error(
      message?.refusal?.trim() ||
        `OpenAI returned no valid Strategic Plan recommendations for holes ${holeList}.`
    );
  }

  return parsed.recommendations.map((row) => {
    const rationale = row.rationale?.trim() || null;
    const source_excerpt = row.source_excerpt.trim();
    return {
      clientKey: crypto.randomUUID(),
      included: true,
      hole_number: row.hole_number,
      area: row.area,
      recommendation_text: row.recommendation_text.trim(),
      rationale,
      source_excerpt,
      grounding: sourceExcerptGrounding(sourceText, source_excerpt),
      validation_flags: [] as string[],
    };
  });
}

export async function extractStrategicPlanRecommendations(
  sourceText: string
): Promise<StrategicPlanReviewRow[]> {
  const result = await extractStrategicPlanRecommendationsWithMetrics(sourceText);
  return result.recommendations;
}

export async function extractStrategicPlanRecommendationsWithMetrics(
  sourceText: string
): Promise<{
  recommendations: StrategicPlanReviewRow[];
  metrics: StrategicPlanExtractionMetrics;
}> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");

  const segments = segmentStrategicPlanSource(sourceText);
  const actionableBulletEstimate = segments
    .flatMap((hole) => hole.areas.flatMap((area) => area.bullets))
    .filter((bullet) => !bullet.isNoOp).length;

  const client = new OpenAI({ apiKey });
  const chunks = chunkHoles(segments, HOLE_CHUNK_SIZE);
  const rawRows: StrategicPlanReviewRow[] = [];

  for (const chunk of chunks) {
    const rows = await extractChunk(client, sourceText, chunk);
    rawRows.push(...rows);
  }

  const noopExcluded = rawRows.filter((row) =>
    isNoOpStrategicPlanRecommendation(row.recommendation_text)
  ).length;

  const recommendations = rawRows
    .filter((row) => !isNoOpStrategicPlanRecommendation(row.recommendation_text))
    .map((row) => applyLikelyMergedValidation(row, sourceText));

  const likelyMergedCount = recommendations.filter((row) =>
    (row.validation_flags ?? []).some((flag) => flag.startsWith("likely_merged:"))
  ).length;

  return {
    recommendations,
    metrics: {
      segmentedHoleCount: segments.filter((h) => h.rawText).length,
      actionableBulletEstimate,
      rawModelCount: rawRows.length,
      noopExcluded,
      likelyMergedCount,
    },
  };
}
