import assert from "node:assert/strict";
import test from "node:test";
import postgres from "postgres";
import { applyStrategicPlanImport } from "./apply-strategic-plan-import";
import type { StrategicPlanReviewRow } from "./strategic-plan-import-schema";
import { prepareIncludedRecommendations } from "./strategic-plan-content-hash";

const databaseUrl = process.env.SUPABASE_DB_URL?.trim();

test(
  "apply is idempotent, rejects stale batches, and permits stable content in separate batches",
  { skip: !databaseUrl, timeout: 30_000 },
  async (t) => {
    const sql = postgres(databaseUrl!, { max: 1, ssl: "require" });
    const documentIds: string[] = [];
    let testUserId: string | null = null;
    let profileExisted = false;
    try {
      const users = await sql<{ id: string; email: string | null }[]>`
        SELECT id, email FROM auth.users ORDER BY created_at LIMIT 1
      `;
      if (!users[0]) {
        t.skip("No authenticated user exists for reviewer foreign keys.");
        return;
      }
      const userId = users[0].id;
      testUserId = userId;
      const existingProfiles = await sql<{ exists: boolean }[]>`
        SELECT EXISTS(SELECT 1 FROM profiles WHERE id = ${userId}) AS exists
      `;
      profileExisted = existingProfiles[0].exists;
      const documentId = crypto.randomUUID();
      const staleDocumentId = crypto.randomUUID();
      const separateBatchDocumentId = crypto.randomUUID();
      documentIds.push(documentId, staleDocumentId, separateBatchDocumentId);
      const batchId = crypto.randomUUID();
      const staleBatchId = crypto.randomUUID();
      const expectedBatchId = crypto.randomUUID();
      await sql`
        INSERT INTO strategic_plan_documents (
          id, title, document_status, import_review_stage, active_import_batch_id
        ) VALUES
          (${documentId}, 'Integration idempotency test', 'under_review', 'in_review', ${batchId}),
          (${staleDocumentId}, 'Integration stale test', 'under_review', 'in_review', ${expectedBatchId}),
          (${separateBatchDocumentId}, 'Integration batch scope test', 'under_review', 'in_review', ${crypto.randomUUID()})
      `;
      const row: StrategicPlanReviewRow = {
        clientKey: "integration-row",
        included: true,
        hole_number: 4,
        area: "fairway_complex",
        recommendation_text: "Restore the fairway width at the landing area.",
        rationale: null,
        source_excerpt: "Restore the fairway width at the landing area.",
        grounding: "verified",
        validation_flags: [],
      };
      const prepared = prepareIncludedRecommendations([row]);
      const first = await applyStrategicPlanImport({
        documentId,
        importBatchId: batchId,
        userId,
        userEmail: users[0].email,
        userFullName: null,
        recommendations: prepared,
      });
      const retry = await applyStrategicPlanImport({
        documentId,
        importBatchId: batchId,
        userId,
        userEmail: users[0].email,
        userFullName: null,
        recommendations: prepared,
      });
      assert.equal(first.idempotent, false);
      assert.equal(retry.idempotent, true);
      assert.equal(retry.recommendationCount, 1);

      await assert.rejects(
        applyStrategicPlanImport({
          documentId: staleDocumentId,
          importBatchId: staleBatchId,
          userId,
          userEmail: users[0].email,
          userFullName: null,
          recommendations: prepared,
        }),
        /stale|newer extraction/
      );

      const otherBatchA = crypto.randomUUID();
      const otherBatchB = crypto.randomUUID();
      await sql`
        INSERT INTO strategic_plan_recommendations (
          strategic_plan_document_id, import_batch_id, hole_number, area,
          recommendation_text, rationale, source_excerpt, source_order,
          content_hash, recommendation_status
        ) VALUES
          (${separateBatchDocumentId}, ${otherBatchA}, ${row.hole_number}, ${row.area},
           ${row.recommendation_text}, ${row.rationale}, ${row.source_excerpt}, 0,
           ${prepared[0].content_hash}, 'approved'),
          (${separateBatchDocumentId}, ${otherBatchB}, ${row.hole_number}, ${row.area},
           ${row.recommendation_text}, ${row.rationale}, ${row.source_excerpt}, 0,
           ${prepared[0].content_hash}, 'approved')
      `;
      const scopedRows = await sql<{ count: number }[]>`
        SELECT count(*)::int AS count
        FROM strategic_plan_recommendations
        WHERE strategic_plan_document_id = ${separateBatchDocumentId}
          AND content_hash = ${prepared[0].content_hash}
      `;
      assert.equal(scopedRows[0].count, 2);
    } finally {
      if (documentIds.length) {
        await sql`
          DELETE FROM strategic_plan_recommendations
          WHERE strategic_plan_document_id IN ${sql(documentIds)}
        `;
        await sql`
          DELETE FROM strategic_plan_documents
          WHERE id IN ${sql(documentIds)}
        `;
      }
      if (testUserId && !profileExisted) {
        await sql`DELETE FROM profiles WHERE id = ${testUserId}`;
      }
      await sql.end({ timeout: 5 });
    }
  }
);
