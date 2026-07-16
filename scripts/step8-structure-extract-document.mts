import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { extractStrategicPlanRecommendationsWithMetrics } from "../src/lib/import/strategic-plan/strategic-plan-import-openai.ts";
import {
  prepareIncludedRecommendations,
  strategicPlanRecommendationContentHash,
} from "../src/lib/import/strategic-plan/strategic-plan-content-hash.ts";
import {
  strategicPlanReviewSessionSchema,
  type StrategicPlanReviewRow,
  type StrategicPlanReviewSession,
} from "../src/lib/import/strategic-plan/strategic-plan-import-schema.ts";
import {
  listActionableStrategicPlanBullets,
  segmentStrategicPlanSource,
  splitStrategicPlanHoleSections,
} from "../src/lib/import/strategic-plan/strategic-plan-segment.ts";

const DOCUMENT_ID = "a2c5428e-ff60-4474-8f5f-a6e8dde5b529";
const PREVIOUS_BATCH_ID = "f65fa86f-aba5-4a72-9b2e-30b5e3cb9441";
const OLD_STRUCTURED_COUNT = 87;
const OLD_BY_HOLE: Record<number, number> = {
  1: 6,
  2: 9,
  3: 3,
  4: 7,
  5: 4,
  6: 7,
  7: 7,
  8: 5,
  10: 4,
  11: 3,
  12: 4,
  14: 4,
  18: 2,
};

function summarize(rows: StrategicPlanReviewRow[]) {
  const byHole = new Map<number, number>();
  for (const row of rows) {
    byHole.set(row.hole_number, (byHole.get(row.hole_number) ?? 0) + 1);
  }
  const duplicateWarnings: string[] = [];
  try {
    prepareIncludedRecommendations(rows);
  } catch (error) {
    duplicateWarnings.push(
      error instanceof Error ? error.message : "duplicate content detected"
    );
  }
  const hashGroups = new Map<string, number>();
  for (const row of rows) {
    const h = strategicPlanRecommendationContentHash(row);
    hashGroups.set(h, (hashGroups.get(h) ?? 0) + 1);
  }
  const duplicateHashes = [...hashGroups.entries()]
    .filter(([, n]) => n > 1)
    .map(([hash, n]) => `${n} rows share content_hash ${hash.slice(0, 12)}…`);

  const likelyMerged = rows.filter((r) =>
    (r.validation_flags ?? []).some((flag) => flag.startsWith("likely_merged:"))
  );

  return {
    total: rows.length,
    byHole: Object.fromEntries([...byHole.entries()].sort(([a], [b]) => a - b)),
    holesWithZero: Array.from({ length: 18 }, (_, i) => i + 1).filter(
      (hole) => !byHole.has(hole)
    ),
    nullRationale: rows.filter((r) => !r.rationale).length,
    questionableGrounding: rows.filter((r) => r.grounding === "questionable"),
    rowsLongerThan220: rows.filter((r) => r.recommendation_text.length > 220),
    likelyMerged,
    duplicateWarnings,
    duplicateHashes,
  };
}

async function main() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    console.error(JSON.stringify({ error: "OPENAI_API_KEY is not available" }));
    process.exit(1);
  }
  console.error(
    JSON.stringify({ openaiKey: { present: true, length: apiKey.length } })
  );

  const url = process.env.SUPABASE_DB_URL?.trim();
  if (!url) throw new Error("SUPABASE_DB_URL is required");

  const sql = postgres(url, { max: 1, ssl: "require" });
  let document: {
    id: string;
    title: string;
    source_filename: string | null;
    source_text: string | null;
    active_import_batch_id: string | null;
  };
  try {
    const rows = await sql<
      {
        id: string;
        title: string;
        source_filename: string | null;
        source_text: string | null;
        active_import_batch_id: string | null;
      }[]
    >`
      SELECT id, title, source_filename, source_text, active_import_batch_id
      FROM strategic_plan_documents
      WHERE id = ${DOCUMENT_ID}
    `;
    if (!rows[0]?.source_text?.trim()) {
      throw new Error("Document not found or has no source_text");
    }
    document = rows[0];
  } finally {
    await sql.end({ timeout: 5 });
  }

  const sourceText = document.source_text!;
  const actionableBullets = listActionableStrategicPlanBullets(sourceText);
  const segments = segmentStrategicPlanSource(sourceText);
  const holeSections = splitStrategicPlanHoleSections(sourceText);

  const { recommendations, metrics: extractionMetrics } =
    await extractStrategicPlanRecommendationsWithMetrics(sourceText);

  const importBatchId = crypto.randomUUID();
  const extractedAt = new Date().toISOString();

  const sql2 = postgres(url, { max: 1, ssl: "require" });
  try {
    await sql2`
      UPDATE strategic_plan_documents
      SET document_status = 'under_review',
          import_review_stage = 'in_review',
          active_import_batch_id = ${importBatchId}
      WHERE id = ${DOCUMENT_ID}
    `;
  } finally {
    await sql2.end({ timeout: 5 });
  }

  const session: StrategicPlanReviewSession = {
    documentId: DOCUMENT_ID,
    importBatchId,
    documentTitle: document.title,
    sourceFilename: document.source_filename ?? "Strategic Plan.pdf",
    extractedAt,
    recommendations,
  };
  const parsed = strategicPlanReviewSessionSchema.safeParse(session);
  if (!parsed.success) {
    throw new Error(`Invalid review session: ${parsed.error.message}`);
  }

  const sessionPath = path.join(
    process.cwd(),
    "scripts",
    "step8-review-session.json"
  );
  fs.writeFileSync(sessionPath, JSON.stringify(session, null, 2), "utf8");

  const metrics = summarize(recommendations);
  const focusHoles = [8, 10, 11, 12, 14, 18];
  const holes131415 = [13, 14, 15].map((hole) => {
    const segment = segments.find((s) => s.hole_number === hole);
    return {
      hole,
      sectionCharCount: holeSections.get(hole)?.length ?? 0,
      segmentedActionableBullets:
        segment?.areas.flatMap((a) => a.bullets).filter((b) => !b.isNoOp)
          .length ?? 0,
      extractedCount: metrics.byHole[String(hole) as unknown as number] ??
        (metrics.byHole as Record<string, number>)[String(hole)] ??
        0,
      areas: (segment?.areas ?? []).map((area) => ({
        area: area.area,
        actionable: area.bullets.filter((b) => !b.isNoOp).map((b) => b.text),
        noOps: area.bullets.filter((b) => b.isNoOp).map((b) => b.text),
      })),
      rows: recommendations
        .filter((r) => r.hole_number === hole)
        .map((r) => ({
          area: r.area,
          grounding: r.grounding,
          validation_flags: r.validation_flags,
          recommendation_text: r.recommendation_text.slice(0, 160),
          rationale: r.rationale,
          source_excerpt: r.source_excerpt?.slice(0, 100),
        })),
    };
  });

  const comparison = {
    previousBatchIdLeftUnchanged: PREVIOUS_BATCH_ID,
    previousActiveBatchId: document.active_import_batch_id,
    oldStructuredCount: OLD_STRUCTURED_COUNT,
    newStructuredCount: metrics.total,
    sourceActionableBulletEstimate: actionableBullets.length,
    gapSourceBulletsMinusStructured:
      actionableBullets.length - metrics.total,
    rowsLongerThan220: metrics.rowsLongerThan220.length,
    likelyMergedCount: metrics.likelyMerged.length,
    noopExcluded: extractionMetrics.noopExcluded,
    focusHoleBeforeAfter: Object.fromEntries(
      focusHoles.map((hole) => [
        hole,
        {
          before: OLD_BY_HOLE[hole] ?? 0,
          after:
            (metrics.byHole as Record<string, number>)[String(hole)] ?? 0,
        },
      ])
    ),
  };

  console.log(
    JSON.stringify(
      {
        documentId: DOCUMENT_ID,
        sourceTextCharCount: sourceText.length,
        importFinalized: false,
        sessionValid: parsed.success,
        sessionPath,
        reviewUrl: "/strategic-plan/documents/import/review",
        sessionStorageKey: "mccc_strategic_plan_import_v1",
        importBatchId,
        previousFailedQualityBatchId: PREVIOUS_BATCH_ID,
        extractionMetrics,
        metrics: {
          total: metrics.total,
          byHole: metrics.byHole,
          holesWithZero: metrics.holesWithZero,
          nullRationale: metrics.nullRationale,
          questionableGroundingCount: metrics.questionableGrounding.length,
          rowsLongerThan220Count: metrics.rowsLongerThan220.length,
          rowsLongerThan220: metrics.rowsLongerThan220.map((r) => ({
            hole: r.hole_number,
            area: r.area,
            len: r.recommendation_text.length,
            flags: r.validation_flags,
            text: r.recommendation_text.slice(0, 140),
          })),
          likelyMerged: metrics.likelyMerged.map((r) => ({
            hole: r.hole_number,
            area: r.area,
            flags: r.validation_flags,
            text: r.recommendation_text.slice(0, 160),
          })),
          duplicateWarnings: metrics.duplicateWarnings,
          duplicateHashes: metrics.duplicateHashes,
        },
        comparison,
        holes131415,
        recommendations,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
