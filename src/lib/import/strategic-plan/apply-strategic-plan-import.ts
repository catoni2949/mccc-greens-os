import { createSetupSql } from "@/lib/setup/db";
import {
  canFinalizeStrategicPlanDocument,
  type StrategicPlanReviewRow,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";

export type PreparedStrategicPlanRecommendation = StrategicPlanReviewRow & {
  source_order: number;
  content_hash: string;
};

export type ApplyStrategicPlanResult = {
  documentId: string;
  importBatchId: string;
  recommendationCount: number;
  idempotent: boolean;
};

export async function applyStrategicPlanImport(input: {
  documentId: string;
  importBatchId: string;
  userId: string;
  userEmail: string | null;
  userFullName: string | null;
  recommendations: PreparedStrategicPlanRecommendation[];
}): Promise<ApplyStrategicPlanResult> {
  const sql = createSetupSql();
  try {
    return await sql.begin(async (tx) => {
      const documents = await tx<
        {
          id: string;
          document_status: string;
          import_review_stage: string;
          active_import_batch_id: string | null;
        }[]
      >`
        SELECT id, document_status, import_review_stage, active_import_batch_id
        FROM strategic_plan_documents
        WHERE id = ${input.documentId}
        FOR UPDATE
      `;
      const document = documents[0];
      if (!document) throw new Error("Strategic Plan document not found.");
      if (document.active_import_batch_id !== input.importBatchId) {
        throw new Error(
          "This review session is stale or has been replaced by a newer extraction."
        );
      }
      if (document.import_review_stage === "import_finalized") {
        const rows = await tx<{ count: number }[]>`
          SELECT count(*)::int AS count
          FROM strategic_plan_recommendations
          WHERE strategic_plan_document_id = ${input.documentId}
            AND import_batch_id = ${input.importBatchId}
        `;
        return {
          documentId: input.documentId,
          importBatchId: input.importBatchId,
          recommendationCount: rows[0]?.count ?? 0,
          idempotent: true,
        };
      }
      if (!canFinalizeStrategicPlanDocument(document)) {
        throw new Error(
          `Document cannot be finalized from ${document.document_status}/${document.import_review_stage}.`
        );
      }

      // The schema's signup trigger normally creates this row. Upserting here
      // repairs legacy auth users that predate the trigger so reviewer FKs stay
      // truthful instead of being dropped or misused.
      await tx`
        INSERT INTO profiles (id, email, full_name)
        VALUES (${input.userId}, ${input.userEmail}, ${input.userFullName})
        ON CONFLICT (id) DO NOTHING
      `;

      for (const row of input.recommendations) {
        await tx`
          INSERT INTO strategic_plan_recommendations (
            strategic_plan_document_id,
            import_batch_id,
            hole_number,
            area,
            recommendation_text,
            rationale,
            source_excerpt,
            source_order,
            content_hash,
            recommendation_status,
            reviewed_by,
            reviewed_at
          ) VALUES (
            ${input.documentId},
            ${input.importBatchId},
            ${row.hole_number},
            ${row.area},
            ${row.recommendation_text},
            ${row.rationale},
            ${row.source_excerpt},
            ${row.source_order},
            ${row.content_hash},
            'approved',
            ${input.userId},
            now()
          )
        `;
      }

      await tx`
        UPDATE strategic_plan_documents
        SET import_review_stage = 'import_finalized',
            active_import_batch_id = ${input.importBatchId},
            imported_by = ${input.userId},
            imported_at = now()
        WHERE id = ${input.documentId}
      `;
      return {
        documentId: input.documentId,
        importBatchId: input.importBatchId,
        recommendationCount: input.recommendations.length,
        idempotent: false,
      };
    });
  } finally {
    await sql.end({ timeout: 10 });
  }
}
