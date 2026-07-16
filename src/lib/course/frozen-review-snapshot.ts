import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  FROZEN_REVIEW_BATCH_ID,
  FROZEN_REVIEW_DOCUMENT_ID,
  FROZEN_REVIEW_EXPECTED_COUNT,
  FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT,
  assembleFrozenReviewSnapshot,
  filterHole4Recommendations,
  type AssembledFrozenReviewSnapshot,
  type LoadedFrozenReviewRecommendation,
} from "@/lib/course/review-snapshot-digest";

export type FrozenReviewBatch = AssembledFrozenReviewSnapshot["batch"];
export type FrozenReviewDocumentMeta = AssembledFrozenReviewSnapshot["document"];
export type FrozenReviewRecommendation = LoadedFrozenReviewRecommendation;
export type FrozenReviewSnapshot = AssembledFrozenReviewSnapshot;

/**
 * Load the locked frozen review snapshot from Supabase (server-only, read-only).
 * Fails loudly on incomplete or mismatched data.
 */
export async function getFrozenReviewSnapshot(): Promise<FrozenReviewSnapshot> {
  const supabase = createClient();

  const [{ data: batchRaw, error: batchError }, { data: documentRaw, error: documentError }] =
    await Promise.all([
      supabase
        .from("strategic_plan_review_batches")
        .select(
          "import_batch_id, strategic_plan_document_id, source_artifact_sha256, canonical_snapshot_sha256, recommendation_count, materialized_by, materialized_at"
        )
        .eq("import_batch_id", FROZEN_REVIEW_BATCH_ID)
        .maybeSingle(),
      supabase
        .from("strategic_plan_documents")
        .select(
          "id, title, source_filename, source_file_id, version_label, plan_year, document_status, import_review_stage, active_import_batch_id"
        )
        .eq("id", FROZEN_REVIEW_DOCUMENT_ID)
        .maybeSingle(),
    ]);

  if (batchError) throw new Error(batchError.message);
  if (documentError) throw new Error(documentError.message);

  const { data: rowsRaw, error: rowsError } = await supabase
    .from("strategic_plan_review_recommendations")
    .select(
      "id, review_batch_id, client_key, review_order, hole_number, area, recommendation_text, rationale, source_excerpt, included, grounding, validation_flags, content_hash"
    )
    .eq("review_batch_id", FROZEN_REVIEW_BATCH_ID)
    .order("review_order", { ascending: true });

  if (rowsError) throw new Error(rowsError.message);

  return assembleFrozenReviewSnapshot({
    batch: batchRaw as AssembledFrozenReviewSnapshot["batch"] | null,
    document: documentRaw as AssembledFrozenReviewSnapshot["document"] | null,
    recommendations: (rowsRaw ?? []) as Parameters<
      typeof assembleFrozenReviewSnapshot
    >[0]["recommendations"],
  });
}

export async function getFrozenReviewRecommendationsForHole(
  holeNumber: number
): Promise<FrozenReviewRecommendation[]> {
  if (holeNumber !== 4) {
    throw new Error("Gate A repository hole helper is locked to Hole 4.");
  }
  const snapshot = await getFrozenReviewSnapshot();
  return filterHole4Recommendations(snapshot.recommendations);
}

export {
  FROZEN_REVIEW_BATCH_ID,
  FROZEN_REVIEW_DOCUMENT_ID,
  FROZEN_REVIEW_EXPECTED_COUNT,
  FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT,
};
