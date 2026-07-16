import { createHash } from "node:crypto";
import {
  STRATEGIC_PLAN_AREAS,
  strategicPlanReviewSessionSchema,
  type StrategicPlanArea,
  type StrategicPlanReviewRow,
  type StrategicPlanReviewSession,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";
import { strategicPlanRecommendationContentHash } from "@/lib/import/strategic-plan/strategic-plan-content-hash";

export const FROZEN_REVIEW_DOCUMENT_ID =
  "a2c5428e-ff60-4474-8f5f-a6e8dde5b529";
export const FROZEN_REVIEW_BATCH_ID =
  "ba2b75a0-8e0e-4ae5-aa88-7fd6ef710d88";
export const FROZEN_REVIEW_EXPECTED_COUNT = 181;
export const FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT = 10;

/** Locked approved digests for the frozen Mill Creek review artifact. */
export const FROZEN_REVIEW_SOURCE_ARTIFACT_SHA256 =
  "bb44a29d845eab560d8ea8d0ed25375867e459c5576243b5c20c6317d5257196";
export const FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256 =
  "a4c0cd9ebc556fd38038efdd2dfaebcee59b2946715631c0c826a9885fda5b2a";

export type ExpectedSnapshotDigests = {
  source_artifact_sha256: string;
  canonical_snapshot_sha256: string;
};

const AREA_SET = new Set<string>(STRATEGIC_PLAN_AREAS);
const HEX64 = /^[0-9a-f]{64}$/;

export type SnapshotPersistRow = {
  client_key: string;
  review_order: number;
  hole_number: number;
  area: StrategicPlanArea;
  recommendation_text: string;
  rationale: string | null;
  source_excerpt: string | null;
  included: boolean;
  grounding: "verified" | "questionable";
  validation_flags: string[];
  content_hash: string;
};

export type SnapshotValidationResult = {
  session: StrategicPlanReviewSession;
  rows: SnapshotPersistRow[];
  source_artifact_sha256: string;
  canonical_snapshot_sha256: string;
  recommendation_count: number;
  hole_4_count: number;
  ordered_content_hashes: string[];
};

export type RedactedSnapshotDiagnostics = {
  documentId: string;
  importBatchId: string;
  recommendation_count: number;
  hole_4_count: number;
  unique_client_keys: number;
  unique_content_hashes: number;
  source_artifact_sha256_prefix: string;
  canonical_snapshot_sha256_prefix: string;
  included_count: number;
  excluded_count: number;
  grounding: { verified: number; questionable: number };
};

export function sha256HexOfBytes(bytes: Uint8Array | Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function sha256HexOfUtf8(text: string): string {
  return createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
}

/** Canonical snapshot digest over validated persist rows (Phase 0.85). */
export function computeCanonicalSnapshotSha256(
  rows: SnapshotPersistRow[]
): string {
  const ordered = [...rows].sort((a, b) => a.review_order - b.review_order);
  const tuples = ordered.map((row) => [
    row.review_order,
    row.client_key,
    row.hole_number,
    row.area,
    row.recommendation_text,
    row.rationale,
    row.source_excerpt,
    row.included,
    row.grounding,
    [...row.validation_flags].sort(),
    row.content_hash,
  ]);
  return sha256HexOfUtf8(JSON.stringify(tuples));
}

export function assertLowercaseHex64(value: string, label: string): void {
  if (!HEX64.test(value)) {
    throw new Error(`${label} must be a 64-character lowercase hex digest.`);
  }
}

function assertSessionLockedIds(session: StrategicPlanReviewSession): void {
  if (session.documentId !== FROZEN_REVIEW_DOCUMENT_ID) {
    throw new Error("Parsed documentId does not match the locked document.");
  }
  if (session.importBatchId !== FROZEN_REVIEW_BATCH_ID) {
    throw new Error("Parsed importBatchId does not match the locked batch.");
  }
}

function toPersistRow(
  row: StrategicPlanReviewRow,
  review_order: number
): SnapshotPersistRow {
  if (!row.clientKey.trim()) {
    throw new Error(`Empty client_key at review_order ${review_order}.`);
  }
  if (!AREA_SET.has(row.area)) {
    throw new Error(`Invalid area at review_order ${review_order}.`);
  }
  if (row.grounding !== "verified" && row.grounding !== "questionable") {
    throw new Error(`Invalid grounding at review_order ${review_order}.`);
  }
  if (!row.recommendation_text.trim()) {
    throw new Error(`Empty recommendation_text at review_order ${review_order}.`);
  }
  const flags = row.validation_flags ?? [];
  if (flags.some((flag) => flag == null)) {
    throw new Error(`Null validation_flags entry at review_order ${review_order}.`);
  }
  const content_hash = strategicPlanRecommendationContentHash(row);
  assertLowercaseHex64(content_hash, `content_hash at review_order ${review_order}`);
  return {
    client_key: row.clientKey,
    review_order,
    hole_number: row.hole_number,
    area: row.area,
    recommendation_text: row.recommendation_text,
    rationale: row.rationale,
    source_excerpt: row.source_excerpt,
    included: row.included,
    grounding: row.grounding,
    validation_flags: [...flags],
    content_hash,
  };
}

function assertExpectedDigests(
  actual: {
    source_artifact_sha256: string;
    canonical_snapshot_sha256: string;
  },
  expected: ExpectedSnapshotDigests
): void {
  if (actual.source_artifact_sha256 !== expected.source_artifact_sha256) {
    throw new Error(
      "Source artifact digest does not match the approved frozen digest."
    );
  }
  if (actual.canonical_snapshot_sha256 !== expected.canonical_snapshot_sha256) {
    throw new Error(
      "Canonical snapshot digest does not match the approved frozen digest."
    );
  }
}

/**
 * Validate a parsed review session for frozen snapshot persistence.
 * Preserves all rows (including excluded). Does not use prepareIncludedRecommendations.
 * When expectedDigests is provided, both digests must match exactly (fail closed).
 */
export function validateFrozenReviewSnapshotSession(
  raw: unknown,
  sourceArtifactBytes: Uint8Array | Buffer,
  expectedDigests?: ExpectedSnapshotDigests
): SnapshotValidationResult {
  const parsed = strategicPlanReviewSessionSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid review session schema: ${parsed.error.issues
        .slice(0, 3)
        .map((issue) => issue.message)
        .join("; ")}`
    );
  }
  const session = parsed.data;
  assertSessionLockedIds(session);

  const recommendations = session.recommendations;
  if (recommendations.length !== FROZEN_REVIEW_EXPECTED_COUNT) {
    throw new Error(
      `Expected ${FROZEN_REVIEW_EXPECTED_COUNT} recommendations, got ${recommendations.length}.`
    );
  }

  const rows = recommendations.map((row, review_order) =>
    toPersistRow(row, review_order)
  );

  for (let i = 0; i < rows.length; i++) {
    if (rows[i].review_order !== i) {
      throw new Error("review_order must be contiguous starting at 0.");
    }
  }

  const clientKeys = new Set<string>();
  const hashes = new Set<string>();
  for (const row of rows) {
    if (clientKeys.has(row.client_key)) {
      throw new Error("Duplicate client_key in review session.");
    }
    if (hashes.has(row.content_hash)) {
      throw new Error("Duplicate content_hash in review session.");
    }
    clientKeys.add(row.client_key);
    hashes.add(row.content_hash);
  }

  const hole_4_count = rows.filter((row) => row.hole_number === 4).length;
  if (hole_4_count !== FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT) {
    throw new Error(
      `Expected ${FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT} Hole 4 recommendations, got ${hole_4_count}.`
    );
  }

  const source_artifact_sha256 = sha256HexOfBytes(sourceArtifactBytes);
  assertLowercaseHex64(source_artifact_sha256, "source_artifact_sha256");
  const canonical_snapshot_sha256 = computeCanonicalSnapshotSha256(rows);
  assertLowercaseHex64(canonical_snapshot_sha256, "canonical_snapshot_sha256");

  const result: SnapshotValidationResult = {
    session,
    rows,
    source_artifact_sha256,
    canonical_snapshot_sha256,
    recommendation_count: rows.length,
    hole_4_count,
    ordered_content_hashes: rows.map((row) => row.content_hash),
  };

  if (expectedDigests) {
    assertExpectedDigests(result, expectedDigests);
  }

  return result;
}

/**
 * Materializer entry: validate artifact and enforce both approved locked digests.
 */
export function validateLockedFrozenReviewArtifact(
  raw: unknown,
  sourceArtifactBytes: Uint8Array | Buffer
): SnapshotValidationResult {
  return validateFrozenReviewSnapshotSession(raw, sourceArtifactBytes, {
    source_artifact_sha256: FROZEN_REVIEW_SOURCE_ARTIFACT_SHA256,
    canonical_snapshot_sha256: FROZEN_REVIEW_CANONICAL_SNAPSHOT_SHA256,
  });
}

/**
 * Recompute canonical digest from database-returned child rows and compare
 * against the approved digest and the stored parent digest.
 */
export function verifyPersistedChildRowsCanonical(input: {
  children: SnapshotPersistRow[];
  stored_canonical_snapshot_sha256: string;
  approved_canonical_snapshot_sha256: string;
  expected_ordered_content_hashes: string[];
  expected_count?: number;
  expected_hole_4_count?: number;
}): string {
  const expected_count = input.expected_count ?? FROZEN_REVIEW_EXPECTED_COUNT;
  const expected_hole_4_count =
    input.expected_hole_4_count ?? FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT;
  const { children } = input;

  if (children.length !== expected_count) {
    throw new Error(
      `Persisted child count mismatch: expected ${expected_count}, got ${children.length}.`
    );
  }
  for (let i = 0; i < children.length; i++) {
    if (children[i].review_order !== i) {
      throw new Error("Persisted review_order is not contiguous ascending from 0.");
    }
  }
  const hole_4_count = children.filter((row) => row.hole_number === 4).length;
  if (hole_4_count !== expected_hole_4_count) {
    throw new Error(
      `Persisted Hole 4 count mismatch: expected ${expected_hole_4_count}, got ${hole_4_count}.`
    );
  }
  if (
    input.expected_ordered_content_hashes.length !== children.length
  ) {
    throw new Error("Expected content-hash sequence length mismatch.");
  }
  for (let i = 0; i < children.length; i++) {
    if (children[i].content_hash !== input.expected_ordered_content_hashes[i]) {
      throw new Error("Persisted ordered content_hash sequence mismatch.");
    }
  }

  const recomputed = computeCanonicalSnapshotSha256(children);
  assertLowercaseHex64(recomputed, "recomputed canonical_snapshot_sha256");
  if (recomputed !== input.approved_canonical_snapshot_sha256) {
    throw new Error(
      "Recomputed canonical digest from persisted rows does not match the approved digest."
    );
  }
  if (recomputed !== input.stored_canonical_snapshot_sha256) {
    throw new Error(
      "Recomputed canonical digest from persisted rows does not match the stored parent digest."
    );
  }
  return recomputed;
}

export function buildRedactedSnapshotDiagnostics(
  result: SnapshotValidationResult
): RedactedSnapshotDiagnostics {
  const grounding = { verified: 0, questionable: 0 };
  let included_count = 0;
  let excluded_count = 0;
  for (const row of result.rows) {
    if (row.included) included_count += 1;
    else excluded_count += 1;
    grounding[row.grounding] += 1;
  }
  return {
    documentId: result.session.documentId,
    importBatchId: result.session.importBatchId,
    recommendation_count: result.recommendation_count,
    hole_4_count: result.hole_4_count,
    unique_client_keys: result.rows.length,
    unique_content_hashes: result.ordered_content_hashes.length,
    source_artifact_sha256_prefix: result.source_artifact_sha256.slice(0, 12),
    canonical_snapshot_sha256_prefix: result.canonical_snapshot_sha256.slice(0, 12),
    included_count,
    excluded_count,
    grounding,
  };
}

export type LoadedFrozenReviewBatch = {
  import_batch_id: string;
  strategic_plan_document_id: string;
  source_artifact_sha256: string;
  canonical_snapshot_sha256: string;
  recommendation_count: number;
  materialized_by: string;
  materialized_at: string;
};

export type LoadedFrozenReviewDocument = {
  id: string;
  title: string;
  source_filename: string | null;
  source_file_id: string | null;
  version_label: string | null;
  plan_year: number | null;
  document_status: string;
  import_review_stage: string;
  active_import_batch_id: string | null;
};

export type LoadedFrozenReviewRecommendation = {
  id: string;
  review_batch_id: string;
  client_key: string;
  review_order: number;
  hole_number: number;
  area: StrategicPlanArea;
  recommendation_text: string;
  rationale: string | null;
  source_excerpt: string | null;
  included: boolean;
  grounding: "verified" | "questionable";
  validation_flags: string[];
  content_hash: string;
};

export type AssembledFrozenReviewSnapshot = {
  batch: LoadedFrozenReviewBatch;
  document: LoadedFrozenReviewDocument;
  recommendations: LoadedFrozenReviewRecommendation[];
};

/**
 * Assert integrity of a loaded frozen snapshot (pure; no Supabase I/O).
 */
export function assembleFrozenReviewSnapshot(input: {
  batch: LoadedFrozenReviewBatch | null;
  document: LoadedFrozenReviewDocument | null;
  recommendations: Array<{
    id: string;
    review_batch_id: string;
    client_key: string;
    review_order: number;
    hole_number: number;
    area: string;
    recommendation_text: string;
    rationale: string | null;
    source_excerpt: string | null;
    included: boolean;
    grounding: string;
    validation_flags: string[] | null;
    content_hash: string;
  }>;
}): AssembledFrozenReviewSnapshot {
  const { batch, document } = input;
  if (!batch) {
    throw new Error("Frozen review batch not found. Snapshot may not be materialized.");
  }
  if (!document) {
    throw new Error("Locked Strategic Plan document not found.");
  }
  if (batch.import_batch_id !== FROZEN_REVIEW_BATCH_ID) {
    throw new Error("Loaded batch id does not match locked batch.");
  }
  if (batch.strategic_plan_document_id !== FROZEN_REVIEW_DOCUMENT_ID) {
    throw new Error("Frozen batch document relationship mismatch.");
  }
  if (document.id !== batch.strategic_plan_document_id) {
    throw new Error("Document id does not match frozen batch.");
  }
  if (document.active_import_batch_id !== FROZEN_REVIEW_BATCH_ID) {
    throw new Error("Document active_import_batch_id no longer matches frozen batch.");
  }
  if (batch.recommendation_count !== FROZEN_REVIEW_EXPECTED_COUNT) {
    throw new Error(
      `Frozen batch recommendation_count must be ${FROZEN_REVIEW_EXPECTED_COUNT}.`
    );
  }

  const recommendations: LoadedFrozenReviewRecommendation[] = input.recommendations.map(
    (row) => {
      if (row.grounding !== "verified" && row.grounding !== "questionable") {
        throw new Error(`Unexpected grounding value for recommendation ${row.id}.`);
      }
      if (!AREA_SET.has(row.area)) {
        throw new Error(`Unexpected area value for recommendation ${row.id}.`);
      }
      return {
        id: row.id,
        review_batch_id: row.review_batch_id,
        client_key: row.client_key,
        review_order: row.review_order,
        hole_number: row.hole_number,
        area: row.area as StrategicPlanArea,
        recommendation_text: row.recommendation_text,
        rationale: row.rationale,
        source_excerpt: row.source_excerpt,
        included: row.included,
        grounding: row.grounding,
        validation_flags: row.validation_flags ?? [],
        content_hash: row.content_hash,
      };
    }
  );

  if (recommendations.length !== FROZEN_REVIEW_EXPECTED_COUNT) {
    throw new Error(
      `Expected ${FROZEN_REVIEW_EXPECTED_COUNT} snapshot rows, got ${recommendations.length}.`
    );
  }
  for (let i = 0; i < recommendations.length; i++) {
    if (recommendations[i].review_order !== i) {
      throw new Error("Snapshot review_order is not contiguous ascending from 0.");
    }
    if (recommendations[i].review_batch_id !== FROZEN_REVIEW_BATCH_ID) {
      throw new Error("Child review_batch_id does not match locked batch.");
    }
  }

  return { batch, document, recommendations };
}

export function filterHole4Recommendations(
  recommendations: LoadedFrozenReviewRecommendation[]
): LoadedFrozenReviewRecommendation[] {
  const rows = recommendations.filter((row) => row.hole_number === 4);
  if (rows.length !== FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT) {
    throw new Error(
      `Expected ${FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT} Hole 4 rows, got ${rows.length}.`
    );
  }
  return rows;
}

export type MaterializerMode = "dry-run" | "preflight" | "execute" | "verify";

export function parseMaterializerArgs(argv: string[]): {
  mode: MaterializerMode;
  actor: string | null;
} {
  let execute = false;
  let verify = false;
  let preflight = false;
  let actor: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--execute") execute = true;
    else if (arg === "--verify") verify = true;
    else if (arg === "--preflight") preflight = true;
    else if (arg === "--actor") {
      actor = argv[++i] ?? null;
      if (!actor) throw new Error("--actor requires a UUID.");
    } else if (arg.startsWith("--actor=")) {
      actor = arg.slice("--actor=".length);
      if (!actor) throw new Error("--actor requires a UUID.");
    } else if (
      arg === "--document" ||
      arg === "--batch" ||
      arg === "--artifact" ||
      arg.startsWith("--document=") ||
      arg.startsWith("--batch=") ||
      arg.startsWith("--artifact=")
    ) {
      throw new Error(
        "Document, batch, and artifact path are locked and cannot be overridden."
      );
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  const modeFlags = [execute, verify, preflight].filter(Boolean).length;
  if (modeFlags > 1) {
    throw new Error(
      "--preflight, --execute, and --verify are mutually exclusive."
    );
  }
  if ((execute || preflight) && !actor) {
    throw new Error(
      `${execute ? "--execute" : "--preflight"} requires --actor <uuid>.`
    );
  }
  if (actor && !execute && !preflight) {
    throw new Error("--actor is only valid with --preflight or --execute.");
  }
  if (verify) return { mode: "verify", actor: null };
  if (preflight) return { mode: "preflight", actor };
  if (execute) return { mode: "execute", actor };
  return { mode: "dry-run", actor: null };
}
