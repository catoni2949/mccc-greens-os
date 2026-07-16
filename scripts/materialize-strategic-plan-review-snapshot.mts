/**
 * One-time frozen review snapshot materializer.
 * Default: local dry-run. Writes only with --execute.
 * --preflight is read-only DB precondition check. Never touches apply tables.
 *
 * Gate A: do not run database-capable modes without explicit later approval.
 */
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import {
  FROZEN_REVIEW_BATCH_ID,
  FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256,
  FROZEN_REVIEW_DOCUMENT_ID,
  FROZEN_REVIEW_EXPECTED_COUNT,
  FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT,
  FROZEN_REVIEW_SOURCE_ARTIFACT_SHA256,
  buildRedactedSnapshotDiagnostics,
  parseMaterializerArgs,
  validateLockedFrozenReviewArtifact,
  verifyPersistedChildRowsCanonical,
  type SnapshotPersistRow,
  type SnapshotValidationResult,
} from "../src/lib/course/review-snapshot-digest.ts";

const ARTIFACT_PATH = path.join(
  process.cwd(),
  "scripts",
  "step8-review-session.json"
);

function loadAndValidateLockedArtifact(): SnapshotValidationResult {
  if (!fs.existsSync(ARTIFACT_PATH)) {
    throw new Error(`Artifact not found: ${ARTIFACT_PATH}`);
  }
  const bytes = fs.readFileSync(ARTIFACT_PATH);
  const raw = JSON.parse(bytes.toString("utf8"));
  return validateLockedFrozenReviewArtifact(raw, bytes);
}

function requireDbUrl(): string {
  const url = process.env.SUPABASE_DB_URL?.trim();
  if (!url) throw new Error("SUPABASE_DB_URL is required for this script.");
  return url;
}

async function assertActorProfile(
  sql: postgres.Sql | postgres.TransactionSql,
  actor: string
): Promise<void> {
  const rows = await sql<{ id: string }[]>`
    SELECT id FROM profiles WHERE id = ${actor}
  `;
  if (!rows[0]) {
    throw new Error("Actor profile does not exist; refuse invented users.");
  }
}

async function assertDocumentPreconditions(
  sql: postgres.Sql | postgres.TransactionSql
): Promise<void> {
  const docs = await sql<
    {
      id: string;
      import_review_stage: string;
      imported_at: string | null;
      active_import_batch_id: string | null;
    }[]
  >`
    SELECT id, import_review_stage, imported_at, active_import_batch_id
    FROM strategic_plan_documents
    WHERE id = ${FROZEN_REVIEW_DOCUMENT_ID}
  `;
  const document = docs[0];
  if (!document) throw new Error("Locked Strategic Plan document not found.");
  if (document.active_import_batch_id !== FROZEN_REVIEW_BATCH_ID) {
    throw new Error("Document active_import_batch_id does not match locked batch.");
  }
  if (document.import_review_stage !== "in_review") {
    throw new Error(
      `Document import_review_stage must be in_review (got ${document.import_review_stage}).`
    );
  }
  if (document.imported_at != null) {
    throw new Error("Document imported_at must be null before snapshot materialization.");
  }

  const finalized = await sql<{ n: number }[]>`
    SELECT count(*)::int AS n
    FROM strategic_plan_recommendations
    WHERE import_batch_id = ${FROZEN_REVIEW_BATCH_ID}
  `;
  if ((finalized[0]?.n ?? 0) !== 0) {
    throw new Error(
      "Finalized strategic_plan_recommendations already exist for this batch."
    );
  }
}

async function assertSnapshotAbsent(
  sql: postgres.Sql | postgres.TransactionSql
): Promise<void> {
  const existing = await sql<{ import_batch_id: string }[]>`
    SELECT import_batch_id
    FROM strategic_plan_review_batches
    WHERE import_batch_id = ${FROZEN_REVIEW_BATCH_ID}
  `;
  if (existing[0]) {
    throw new Error("Snapshot already exists for this import_batch_id.");
  }
}

async function runReadOnlyPreflight(
  sql: postgres.Sql,
  actor: string
): Promise<void> {
  await sql.begin("read only", async (tx) => {
    await assertActorProfile(tx, actor);
    await assertDocumentPreconditions(tx);
    await assertSnapshotAbsent(tx);
  });
}

async function verifyPersistedSnapshot(sql: postgres.Sql): Promise<{
  recommendation_count: number;
  hole_4_count: number;
  ordered_content_hashes: string[];
  canonical_snapshot_sha256: string;
}> {
  const batch = await sql<
    {
      recommendation_count: number;
      canonical_snapshot_sha256: string;
      strategic_plan_document_id: string;
    }[]
  >`
    SELECT recommendation_count, canonical_snapshot_sha256, strategic_plan_document_id
    FROM strategic_plan_review_batches
    WHERE import_batch_id = ${FROZEN_REVIEW_BATCH_ID}
  `;
  if (!batch[0]) throw new Error("Snapshot batch not found during verify.");
  if (batch[0].strategic_plan_document_id !== FROZEN_REVIEW_DOCUMENT_ID) {
    throw new Error("Persisted batch document id mismatch.");
  }
  if (
    batch[0].canonical_snapshot_sha256 !== FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256
  ) {
    throw new Error("Persisted parent canonical digest is not the approved digest.");
  }

  const children = await sql<{ content_hash: string; hole_number: number }[]>`
    SELECT content_hash, hole_number
    FROM strategic_plan_review_recommendations
    WHERE review_batch_id = ${FROZEN_REVIEW_BATCH_ID}
    ORDER BY review_order ASC
  `;
  const recommendation_count = children.length;
  const hole_4_count = children.filter((row) => row.hole_number === 4).length;
  if (recommendation_count !== batch[0].recommendation_count) {
    throw new Error("Persisted recommendation_count does not match child rows.");
  }
  return {
    recommendation_count,
    hole_4_count,
    ordered_content_hashes: children.map((row) => row.content_hash),
    canonical_snapshot_sha256: batch[0].canonical_snapshot_sha256,
  };
}

async function insertSnapshot(
  sql: postgres.Sql,
  actor: string,
  validated: SnapshotValidationResult
): Promise<void> {
  await sql.begin(async (tx) => {
    await assertActorProfile(tx, actor);

    const locked = await tx<
      {
        id: string;
        import_review_stage: string;
        imported_at: string | null;
        active_import_batch_id: string | null;
      }[]
    >`
      SELECT id, import_review_stage, imported_at, active_import_batch_id
      FROM strategic_plan_documents
      WHERE id = ${FROZEN_REVIEW_DOCUMENT_ID}
      FOR UPDATE
    `;
    const document = locked[0];
    if (!document) throw new Error("Document missing inside transaction.");
    if (document.active_import_batch_id !== FROZEN_REVIEW_BATCH_ID) {
      throw new Error("Document batch changed inside transaction.");
    }
    if (document.import_review_stage !== "in_review" || document.imported_at != null) {
      throw new Error("Document state changed inside transaction.");
    }

    const existing = await tx<{ import_batch_id: string }[]>`
      SELECT import_batch_id
      FROM strategic_plan_review_batches
      WHERE import_batch_id = ${FROZEN_REVIEW_BATCH_ID}
      FOR UPDATE
    `;
    if (existing[0]) {
      throw new Error("Snapshot already exists for this import_batch_id.");
    }

    const finalized = await tx<{ n: number }[]>`
      SELECT count(*)::int AS n
      FROM strategic_plan_recommendations
      WHERE import_batch_id = ${FROZEN_REVIEW_BATCH_ID}
    `;
    if ((finalized[0]?.n ?? 0) !== 0) {
      throw new Error("Finalized recommendations appeared for this batch.");
    }

    await tx`
      INSERT INTO strategic_plan_review_batches (
        import_batch_id,
        strategic_plan_document_id,
        source_artifact_sha256,
        canonical_snapshot_sha256,
        recommendation_count,
        materialized_by
      ) VALUES (
        ${FROZEN_REVIEW_BATCH_ID},
        ${FROZEN_REVIEW_DOCUMENT_ID},
        ${validated.source_artifact_sha256},
        ${validated.canonical_snapshot_sha256},
        ${validated.recommendation_count},
        ${actor}
      )
    `;

    for (const row of validated.rows) {
      await insertChild(tx, row);
    }

    const childrenRaw = await tx<
      {
        review_order: number;
        client_key: string;
        hole_number: number;
        area: string;
        recommendation_text: string;
        rationale: string | null;
        source_excerpt: string | null;
        included: boolean;
        grounding: string;
        validation_flags: string[] | null;
        content_hash: string;
      }[]
    >`
      SELECT
        review_order,
        client_key,
        hole_number,
        area,
        recommendation_text,
        rationale,
        source_excerpt,
        included,
        grounding,
        validation_flags,
        content_hash
      FROM strategic_plan_review_recommendations
      WHERE review_batch_id = ${FROZEN_REVIEW_BATCH_ID}
      ORDER BY review_order ASC
    `;

    const children: SnapshotPersistRow[] = childrenRaw.map((row) => {
      if (row.grounding !== "verified" && row.grounding !== "questionable") {
        throw new Error("Persisted grounding value is invalid.");
      }
      return {
        client_key: row.client_key,
        review_order: row.review_order,
        hole_number: row.hole_number,
        area: row.area as SnapshotPersistRow["area"],
        recommendation_text: row.recommendation_text,
        rationale: row.rationale,
        source_excerpt: row.source_excerpt,
        included: row.included,
        grounding: row.grounding,
        validation_flags: row.validation_flags ?? [],
        content_hash: row.content_hash,
      };
    });

    const batch = await tx<{ canonical_snapshot_sha256: string }[]>`
      SELECT canonical_snapshot_sha256
      FROM strategic_plan_review_batches
      WHERE import_batch_id = ${FROZEN_REVIEW_BATCH_ID}
    `;
    if (!batch[0]) {
      throw new Error("Parent batch missing after insert.");
    }

    verifyPersistedChildRowsCanonical({
      children,
      stored_canonical_snapshot_sha256: batch[0].canonical_snapshot_sha256,
      approved_canonical_snapshot_sha256: FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256,
      expected_ordered_content_hashes: validated.ordered_content_hashes,
      expected_count: FROZEN_REVIEW_EXPECTED_COUNT,
      expected_hole_4_count: FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT,
    });
  });
}

async function insertChild(
  tx: postgres.TransactionSql,
  row: SnapshotPersistRow
): Promise<void> {
  await tx`
    INSERT INTO strategic_plan_review_recommendations (
      review_batch_id,
      client_key,
      review_order,
      hole_number,
      area,
      recommendation_text,
      rationale,
      source_excerpt,
      included,
      grounding,
      validation_flags,
      content_hash
    ) VALUES (
      ${FROZEN_REVIEW_BATCH_ID},
      ${row.client_key},
      ${row.review_order},
      ${row.hole_number},
      ${row.area},
      ${row.recommendation_text},
      ${row.rationale},
      ${row.source_excerpt},
      ${row.included},
      ${row.grounding},
      ${row.validation_flags},
      ${row.content_hash}
    )
  `;
}

async function main(): Promise<void> {
  const { mode, actor } = parseMaterializerArgs(process.argv.slice(2));
  // Approved-digest enforcement happens here, before any DB connection.
  const validated = loadAndValidateLockedArtifact();
  const diagnostics = buildRedactedSnapshotDiagnostics(validated);
  const review_order_contiguous = validated.rows.every(
    (row, index) => row.review_order === index
  );

  console.log(
    JSON.stringify(
      {
        mode,
        diagnostics: {
          ...diagnostics,
          source_artifact_sha256: validated.source_artifact_sha256,
          canonical_snapshot_sha256: validated.canonical_snapshot_sha256,
          source_matches_approved:
            validated.source_artifact_sha256 ===
            FROZEN_REVIEW_SOURCE_ARTIFACT_SHA256,
          canonical_matches_approved:
            validated.canonical_snapshot_sha256 ===
            FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256,
          review_order_contiguous,
        },
      },
      null,
      2
    )
  );

  if (mode === "dry-run") {
    console.log(
      JSON.stringify({
        ok: true,
        mode,
        database_access: false,
        note: "Local dry-run only. No database connection. Use --preflight --actor for read-only DB checks, or --execute --actor to materialize.",
      })
    );
    return;
  }

  const sql = postgres(requireDbUrl(), { max: 1, ssl: "require" });
  try {
    if (mode === "preflight") {
      await runReadOnlyPreflight(sql, actor!);
      console.log(
        JSON.stringify({
          ok: true,
          mode,
          database_access: true,
          writes: false,
          note: "Preflight is a point-in-time read-only check. --execute revalidates all invariants under its write transaction.",
        })
      );
      return;
    }

    if (mode === "verify") {
      const persisted = await verifyPersistedSnapshot(sql);
      if (persisted.recommendation_count !== FROZEN_REVIEW_EXPECTED_COUNT) {
        throw new Error("Verify failed: recommendation_count.");
      }
      if (persisted.hole_4_count !== FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT) {
        throw new Error("Verify failed: Hole 4 count.");
      }
      if (
        persisted.canonical_snapshot_sha256 !==
        FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256
      ) {
        throw new Error("Verify failed: canonical digest is not approved.");
      }
      for (let i = 0; i < persisted.ordered_content_hashes.length; i++) {
        if (
          persisted.ordered_content_hashes[i] !==
          validated.ordered_content_hashes[i]
        ) {
          throw new Error("Verify failed: ordered content hashes.");
        }
      }
      console.log(
        JSON.stringify({
          ok: true,
          mode,
          recommendation_count: persisted.recommendation_count,
          hole_4_count: persisted.hole_4_count,
          canonical_matches_approved: true,
        })
      );
      return;
    }

    // execute
    await assertActorProfile(sql, actor!);
    await assertDocumentPreconditions(sql);
    await assertSnapshotAbsent(sql);
    try {
      await insertSnapshot(sql, actor!, validated);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/duplicate key|unique constraint/i.test(message)) {
        throw new Error(
          "Snapshot insert conflict (likely concurrent duplicate). Rolled back; no repair attempted."
        );
      }
      throw error;
    }
    console.log(
      JSON.stringify({
        ok: true,
        mode,
        import_batch_id: FROZEN_REVIEW_BATCH_ID,
        recommendation_count: FROZEN_REVIEW_EXPECTED_COUNT,
        note: "Snapshot materialized. strategic_plan_recommendations unchanged.",
      })
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
