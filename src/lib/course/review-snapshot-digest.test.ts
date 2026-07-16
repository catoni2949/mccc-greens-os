import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  FROZEN_REVIEW_BATCH_ID,
  FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256,
  FROZEN_REVIEW_DOCUMENT_ID,
  FROZEN_REVIEW_EXPECTED_COUNT,
  FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT,
  FROZEN_REVIEW_SOURCE_ARTIFACT_SHA256,
  assembleFrozenReviewSnapshot,
  buildRedactedSnapshotDiagnostics,
  computeCanonicalSnapshotSha256,
  filterHole4Recommendations,
  parseMaterializerArgs,
  sha256HexOfBytes,
  validateFrozenReviewSnapshotSession,
  verifyPersistedChildRowsCanonical,
  type SnapshotPersistRow,
} from "./review-snapshot-digest";
import type { StrategicPlanReviewRow } from "@/lib/import/strategic-plan/strategic-plan-import-schema";

function syntheticRow(
  index: number,
  overrides: Partial<StrategicPlanReviewRow> = {}
): StrategicPlanReviewRow {
  let hole_number = index < FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT ? 4 : (index % 18) + 1;
  if (index >= FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT && hole_number === 4) {
    hole_number = 1;
  }
  return {
    clientKey: `synthetic-key-${index}`,
    included: index % 7 !== 0,
    hole_number,
    area: "green_complex",
    recommendation_text: `Synthetic recommendation ${index} for testing only.`,
    rationale: index % 5 === 0 ? null : `Rationale ${index}`,
    source_excerpt: index % 11 === 0 ? null : `Excerpt ${index}`,
    grounding: index % 3 === 0 ? "questionable" : "verified",
    validation_flags:
      index % 4 === 0 ? ["flag_b", "flag_a"] : index % 9 === 0 ? [] : ["flag_a"],
    ...overrides,
  };
}

function syntheticSession(
  overrides: {
    documentId?: string;
    importBatchId?: string;
    recommendations?: StrategicPlanReviewRow[];
  } = {}
) {
  const recommendations =
    overrides.recommendations ??
    Array.from({ length: FROZEN_REVIEW_EXPECTED_COUNT }, (_, i) =>
      syntheticRow(i)
    );
  return {
    documentId: overrides.documentId ?? FROZEN_REVIEW_DOCUMENT_ID,
    importBatchId: overrides.importBatchId ?? FROZEN_REVIEW_BATCH_ID,
    documentTitle: "Synthetic Strategic Plan",
    sourceFilename: "synthetic.pdf",
    extractedAt: "2026-07-15T12:00:00.000Z",
    recommendations,
  };
}

function persistRow(
  index: number,
  overrides: Partial<SnapshotPersistRow> = {}
): SnapshotPersistRow {
  return {
    client_key: `persist-key-${index}`,
    review_order: index,
    hole_number: 1,
    area: "tee_complex",
    recommendation_text: `Persist text ${index}`,
    rationale: null,
    source_excerpt: null,
    included: true,
    grounding: "verified",
    validation_flags: [],
    content_hash: uniqueHash(`persist-${index}`),
    ...overrides,
  };
}

function uniqueHash(seed: string): string {
  return sha256HexOfBytes(Buffer.from(seed, "utf8"));
}

test("source-byte digest is deterministic", () => {
  const bytes = Buffer.from("synthetic-artifact-bytes-v1", "utf8");
  const a = sha256HexOfBytes(bytes);
  const b = sha256HexOfBytes(Buffer.from("synthetic-artifact-bytes-v1", "utf8"));
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, sha256HexOfBytes(Buffer.from("different", "utf8")));
});

test("canonical digest is deterministic and normalizes flag order", () => {
  const base: SnapshotPersistRow[] = [
    {
      client_key: "k0",
      review_order: 0,
      hole_number: 1,
      area: "green_complex",
      recommendation_text: "Expand green",
      rationale: null,
      source_excerpt: "Expand green",
      included: true,
      grounding: "verified",
      validation_flags: ["zebra", "alpha"],
      content_hash: uniqueHash("hash-0"),
    },
    {
      client_key: "k1",
      review_order: 1,
      hole_number: 2,
      area: "tee_complex",
      recommendation_text: "Rebuild tee",
      rationale: "Because",
      source_excerpt: null,
      included: false,
      grounding: "questionable",
      validation_flags: ["alpha", "zebra"],
      content_hash: uniqueHash("hash-1"),
    },
  ];
  const a = computeCanonicalSnapshotSha256(base);
  const b = computeCanonicalSnapshotSha256([
    { ...base[1], validation_flags: ["zebra", "alpha"] },
    { ...base[0], validation_flags: ["alpha", "zebra"] },
  ]);
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test("canonical digest treats JSON nulls distinctly from empty strings", () => {
  const withNull = computeCanonicalSnapshotSha256([
    {
      client_key: "k0",
      review_order: 0,
      hole_number: 1,
      area: "general",
      recommendation_text: "Text",
      rationale: null,
      source_excerpt: null,
      included: true,
      grounding: "verified",
      validation_flags: [],
      content_hash: uniqueHash("n0"),
    },
  ]);
  const withEmpty = computeCanonicalSnapshotSha256([
    {
      client_key: "k0",
      review_order: 0,
      hole_number: 1,
      area: "general",
      recommendation_text: "Text",
      rationale: "",
      source_excerpt: "",
      included: true,
      grounding: "verified",
      validation_flags: [],
      content_hash: uniqueHash("n0"),
    },
  ]);
  assert.notEqual(withNull, withEmpty);
});

test("canonical digest includes included state and review ordering", () => {
  const included = computeCanonicalSnapshotSha256([
    {
      ...persistRow(0, {
        included: true,
        content_hash: uniqueHash("ord-0"),
      }),
    },
  ]);
  const excluded = computeCanonicalSnapshotSha256([
    {
      ...persistRow(0, {
        included: false,
        content_hash: uniqueHash("ord-0"),
      }),
    },
  ]);
  assert.notEqual(included, excluded);

  const orderA = computeCanonicalSnapshotSha256([
    persistRow(0, { content_hash: uniqueHash("a") }),
    persistRow(1, { content_hash: uniqueHash("b") }),
  ]);
  const orderB = computeCanonicalSnapshotSha256([
    persistRow(0, {
      client_key: "persist-key-1",
      recommendation_text: "Persist text 1",
      content_hash: uniqueHash("b"),
    }),
    persistRow(1, {
      client_key: "persist-key-0",
      recommendation_text: "Persist text 0",
      content_hash: uniqueHash("a"),
    }),
  ]);
  assert.notEqual(orderA, orderB);
});

test("validateFrozenReviewSnapshotSession accepts synthetic locked session", () => {
  const session = syntheticSession();
  const bytes = Buffer.from(JSON.stringify(session), "utf8");
  const result = validateFrozenReviewSnapshotSession(session, bytes);
  assert.equal(result.recommendation_count, FROZEN_REVIEW_EXPECTED_COUNT);
  assert.equal(result.hole_4_count, FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT);
  assert.equal(result.rows.length, FROZEN_REVIEW_EXPECTED_COUNT);
  assert.equal(result.rows[0].review_order, 0);
  assert.equal(result.rows[180].review_order, 180);
  assert.ok(result.rows.some((row) => row.included === false));
  assert.ok(result.rows.some((row) => row.included === true));
  assert.equal(result.source_artifact_sha256, sha256HexOfBytes(bytes));
  assert.equal(
    result.canonical_snapshot_sha256,
    computeCanonicalSnapshotSha256(result.rows)
  );
});

test("rejects wrong document or batch ids", () => {
  const bytes = Buffer.from("{}", "utf8");
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({
          documentId: "11111111-1111-4111-8111-111111111111",
        }),
        bytes
      ),
    /locked document/
  );
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({
          importBatchId: "22222222-2222-4222-8222-222222222222",
        }),
        bytes
      ),
    /locked batch/
  );
});

test("rejects invalid recommendation count and Hole 4 count", () => {
  const bytes = Buffer.from("{}", "utf8");
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({
          recommendations: Array.from({ length: 180 }, (_, i) =>
            syntheticRow(i)
          ),
        }),
        bytes
      ),
    /Expected 181/
  );

  const recs = Array.from({ length: FROZEN_REVIEW_EXPECTED_COUNT }, (_, i) =>
    syntheticRow(i, { hole_number: i < 9 ? 4 : 1 })
  );
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({ recommendations: recs }),
        bytes
      ),
    /Expected 10 Hole 4/
  );
});

test("rejects duplicate client keys and content hashes", () => {
  const bytes = Buffer.from("{}", "utf8");
  const dupKey = Array.from({ length: FROZEN_REVIEW_EXPECTED_COUNT }, (_, i) =>
    i === 5 ? syntheticRow(i, { clientKey: "synthetic-key-1" }) : syntheticRow(i)
  );
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({ recommendations: dupKey }),
        bytes
      ),
    /Duplicate client_key/
  );

  const template = syntheticRow(1);
  const dupHash = Array.from(
    { length: FROZEN_REVIEW_EXPECTED_COUNT },
    (_, i) =>
      i === 5
        ? syntheticRow(i, {
            recommendation_text: template.recommendation_text,
            rationale: template.rationale,
            source_excerpt: template.source_excerpt,
            hole_number: template.hole_number,
            area: template.area,
          })
        : syntheticRow(i)
  );
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({ recommendations: dupHash }),
        bytes
      ),
    /Duplicate content_hash/
  );
});

test("rejects invalid taxonomy and grounding via schema", () => {
  const bytes = Buffer.from("{}", "utf8");
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({
          recommendations: Array.from(
            { length: FROZEN_REVIEW_EXPECTED_COUNT },
            (_, i) =>
              i === 0
                ? syntheticRow(i, { area: "bunker" as never })
                : syntheticRow(i)
          ),
        }),
        bytes
      ),
    /Invalid review session schema/
  );
  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(
        syntheticSession({
          recommendations: Array.from(
            { length: FROZEN_REVIEW_EXPECTED_COUNT },
            (_, i) =>
              i === 0
                ? syntheticRow(i, { grounding: "guess" as never })
                : syntheticRow(i)
          ),
        }),
        bytes
      ),
    /Invalid review session schema/
  );
});

test("redacted diagnostics omit recommendation body fields", () => {
  const session = syntheticSession();
  const bytes = Buffer.from(JSON.stringify(session), "utf8");
  const result = validateFrozenReviewSnapshotSession(session, bytes);
  const diagnostics = buildRedactedSnapshotDiagnostics(result);
  const serialized = JSON.stringify(diagnostics);
  assert.equal(diagnostics.recommendation_count, 181);
  assert.equal(diagnostics.hole_4_count, 10);
  assert.ok(!serialized.includes("Synthetic recommendation"));
  assert.ok(!serialized.includes("Rationale"));
  assert.ok(!serialized.includes("Excerpt"));
  assert.ok(!serialized.includes("recommendation_text"));
  assert.ok(!serialized.includes("source_excerpt"));
  assert.equal(diagnostics.source_artifact_sha256_prefix.length, 12);
  assert.equal(diagnostics.canonical_snapshot_sha256_prefix.length, 12);
});

test("approved digest constants equal the locked Gate A values", () => {
  assert.equal(
    FROZEN_REVIEW_SOURCE_ARTIFACT_SHA256,
    "bb44a29d845eab560d8ea8d0ed25375867e459c5576243b5c20c6317d5257196"
  );
  assert.equal(
    FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256,
    "a4c0cd9ebc556fd38038efdd2dfaebcee59b2946715631c0c826a9885fda5b2a"
  );
});

test("generic validation accepts matching synthetic expected digests", () => {
  const session = syntheticSession();
  const bytes = Buffer.from(JSON.stringify(session), "utf8");
  const unchecked = validateFrozenReviewSnapshotSession(session, bytes);
  const checked = validateFrozenReviewSnapshotSession(session, bytes, {
    source_artifact_sha256: unchecked.source_artifact_sha256,
    canonical_snapshot_sha256: unchecked.canonical_snapshot_sha256,
  });
  assert.equal(
    checked.source_artifact_sha256,
    unchecked.source_artifact_sha256
  );
  assert.equal(
    checked.canonical_snapshot_sha256,
    unchecked.canonical_snapshot_sha256
  );
});

test("source and canonical digest mismatches reject without confidential content", () => {
  const session = syntheticSession();
  const bytes = Buffer.from(JSON.stringify(session), "utf8");
  const valid = validateFrozenReviewSnapshotSession(session, bytes);
  const wrongSource = "0".repeat(64);
  const wrongCanonical = "1".repeat(64);

  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(session, bytes, {
        source_artifact_sha256: wrongSource,
        canonical_snapshot_sha256: valid.canonical_snapshot_sha256,
      }),
    (err: Error) => {
      assert.match(err.message, /Source artifact digest does not match/);
      assert.ok(!err.message.includes("Synthetic recommendation"));
      assert.ok(!err.message.includes("Rationale"));
      assert.ok(!err.message.includes("Excerpt"));
      assert.ok(!err.message.includes(valid.rows[0].recommendation_text));
      return true;
    }
  );

  assert.throws(
    () =>
      validateFrozenReviewSnapshotSession(session, bytes, {
        source_artifact_sha256: valid.source_artifact_sha256,
        canonical_snapshot_sha256: wrongCanonical,
      }),
    (err: Error) => {
      assert.match(err.message, /Canonical snapshot digest does not match/);
      assert.ok(!err.message.includes("Synthetic recommendation"));
      assert.ok(!err.message.includes("Rationale"));
      assert.ok(!err.message.includes("Excerpt"));
      assert.ok(!err.message.includes(valid.rows[0].recommendation_text));
      return true;
    }
  );
});

test("verifyPersistedChildRowsCanonical recomputes from returned rows", () => {
  const session = syntheticSession();
  const bytes = Buffer.from(JSON.stringify(session), "utf8");
  const validated = validateFrozenReviewSnapshotSession(session, bytes);
  const recomputed = verifyPersistedChildRowsCanonical({
    children: validated.rows,
    stored_canonical_snapshot_sha256: validated.canonical_snapshot_sha256,
    approved_canonical_snapshot_sha256: validated.canonical_snapshot_sha256,
    expected_ordered_content_hashes: validated.ordered_content_hashes,
  });
  assert.equal(recomputed, validated.canonical_snapshot_sha256);

  assert.throws(
    () =>
      verifyPersistedChildRowsCanonical({
        children: validated.rows,
        stored_canonical_snapshot_sha256: validated.canonical_snapshot_sha256,
        approved_canonical_snapshot_sha256: "f".repeat(64),
        expected_ordered_content_hashes: validated.ordered_content_hashes,
      }),
    /does not match the approved digest/
  );

  assert.throws(
    () =>
      verifyPersistedChildRowsCanonical({
        children: validated.rows,
        stored_canonical_snapshot_sha256: "e".repeat(64),
        approved_canonical_snapshot_sha256: validated.canonical_snapshot_sha256,
        expected_ordered_content_hashes: validated.ordered_content_hashes,
      }),
    /does not match the stored parent digest/
  );
});

test("parseMaterializerArgs enforces modes and locked overrides", () => {
  assert.deepEqual(parseMaterializerArgs([]), {
    mode: "dry-run",
    actor: null,
  });
  assert.deepEqual(
    parseMaterializerArgs([
      "--execute",
      "--actor",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ]),
    {
      mode: "execute",
      actor: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    }
  );
  assert.deepEqual(
    parseMaterializerArgs([
      "--preflight",
      "--actor",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ]),
    {
      mode: "preflight",
      actor: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    }
  );
  assert.deepEqual(parseMaterializerArgs(["--verify"]), {
    mode: "verify",
    actor: null,
  });
  assert.throws(
    () => parseMaterializerArgs(["--execute", "--verify"]),
    /mutually exclusive/
  );
  assert.throws(
    () => parseMaterializerArgs(["--preflight", "--verify"]),
    /mutually exclusive/
  );
  assert.throws(
    () => parseMaterializerArgs(["--preflight", "--execute"]),
    /mutually exclusive/
  );
  assert.throws(() => parseMaterializerArgs(["--execute"]), /requires --actor/);
  assert.throws(
    () => parseMaterializerArgs(["--preflight"]),
    /requires --actor/
  );
  assert.throws(
    () =>
      parseMaterializerArgs([
        "--actor",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      ]),
    /only valid with --preflight or --execute/
  );
  assert.throws(
    () =>
      parseMaterializerArgs([
        "--verify",
        "--actor",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      ]),
    /only valid with --preflight or --execute/
  );
  assert.throws(
    () => parseMaterializerArgs(["--document", "x"]),
    /cannot be overridden/
  );
  assert.throws(
    () => parseMaterializerArgs(["--batch=x"]),
    /cannot be overridden/
  );
  assert.throws(
    () => parseMaterializerArgs(["--artifact", "x"]),
    /cannot be overridden/
  );
  assert.throws(() => parseMaterializerArgs(["--unknown"]), /Unknown argument/);
});

test("assembleFrozenReviewSnapshot asserts ordering and counts via mocks", () => {
  const batch = {
    import_batch_id: FROZEN_REVIEW_BATCH_ID,
    strategic_plan_document_id: FROZEN_REVIEW_DOCUMENT_ID,
    source_artifact_sha256: uniqueHash("source"),
    canonical_snapshot_sha256: uniqueHash("canonical"),
    recommendation_count: FROZEN_REVIEW_EXPECTED_COUNT,
    materialized_by: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    materialized_at: "2026-07-15T12:00:00.000Z",
  };
  const document = {
    id: FROZEN_REVIEW_DOCUMENT_ID,
    title: "Synthetic",
    source_filename: "synthetic.pdf",
    source_file_id: null,
    version_label: null,
    plan_year: 2024,
    document_status: "under_review",
    import_review_stage: "in_review",
    active_import_batch_id: FROZEN_REVIEW_BATCH_ID,
  };
  const recommendations = Array.from(
    { length: FROZEN_REVIEW_EXPECTED_COUNT },
    (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      review_batch_id: FROZEN_REVIEW_BATCH_ID,
      client_key: `ck-${i}`,
      review_order: i,
      hole_number: i < 10 ? 4 : 1,
      area: "green_complex",
      recommendation_text: `Row ${i}`,
      rationale: null,
      source_excerpt: null,
      included: true,
      grounding: "verified" as const,
      validation_flags: [] as string[],
      content_hash: uniqueHash(`row-${i}`),
    })
  );

  const ok = assembleFrozenReviewSnapshot({
    batch,
    document,
    recommendations,
  });
  assert.equal(ok.recommendations.length, 181);
  assert.equal(filterHole4Recommendations(ok.recommendations).length, 10);

  assert.throws(
    () =>
      assembleFrozenReviewSnapshot({
        batch: { ...batch, recommendation_count: 180 },
        document,
        recommendations,
      }),
    /recommendation_count must be 181/
  );

  const badOrder = recommendations.map((row, i) =>
    i === 3 ? { ...row, review_order: 99 } : row
  );
  assert.throws(
    () =>
      assembleFrozenReviewSnapshot({
        batch,
        document,
        recommendations: badOrder,
      }),
    /contiguous ascending/
  );

  assert.throws(
    () =>
      assembleFrozenReviewSnapshot({
        batch,
        document,
        recommendations: recommendations.slice(0, 180),
      }),
    /Expected 181 snapshot rows/
  );

  assert.throws(
    () =>
      assembleFrozenReviewSnapshot({
        batch,
        document: { ...document, active_import_batch_id: null },
        recommendations,
      }),
    /active_import_batch_id/
  );

  assert.throws(
    () => filterHole4Recommendations(ok.recommendations.slice(0, 5)),
    /Expected 10 Hole 4/
  );
});

test("migration 017 encodes RLS and privilege boundary", () => {
  const sql = fs.readFileSync(
    path.join(
      process.cwd(),
      "supabase",
      "migrations",
      "017_strategic_plan_review_snapshot.sql"
    ),
    "utf8"
  );
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table strategic_plan_review_batches from anon/i);
  assert.match(
    sql,
    /revoke all on table strategic_plan_review_recommendations from anon/i
  );
  assert.match(sql, /revoke all on table strategic_plan_review_batches from public/i);
  assert.match(
    sql,
    /revoke insert, update, delete, truncate, references, trigger/i
  );
  assert.match(sql, /grant select on table strategic_plan_review_batches to authenticated/i);
  assert.match(
    sql,
    /grant select on table strategic_plan_review_recommendations to authenticated/i
  );
  assert.match(
    sql,
    /create policy "authenticated_select_strategic_plan_review_batches"/i
  );
  assert.match(
    sql,
    /create policy "authenticated_select_strategic_plan_review_recommendations"/i
  );
  assert.doesNotMatch(sql, /for insert/i);
  assert.doesNotMatch(sql, /for update/i);
  assert.doesNotMatch(sql, /for delete/i);
  assert.doesNotMatch(sql, /to anon/i);
  assert.match(
    sql,
    /strategic_plan_review_recommendations_batch_hole_order_idx/
  );
  assert.doesNotMatch(sql, /updated_at/);
  assert.doesNotMatch(sql, /supersed/);
  assert.doesNotMatch(sql, /expected_count|actual_count|hole_4_count/i);
});
