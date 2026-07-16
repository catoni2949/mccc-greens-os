import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  canFinalizeStrategicPlanDocument,
  isNoOpStrategicPlanRecommendation,
  sourceExcerptGrounding,
  strategicPlanReviewSessionSchema,
  type StrategicPlanReviewRow,
} from "./strategic-plan-import-schema";
import {
  prepareIncludedRecommendations,
  strategicPlanRecommendationContentHash,
} from "./strategic-plan-content-hash";
import { runStrategicPlanIngestOperations } from "./ingest-cleanup";
import {
  extractStrategicPlanPdfText,
  normalizeStrategicPlanExtractedText,
  strategicPlanSourceHash,
} from "./strategic-plan-pdf-text";
import {
  detachTrailingAreaHeadingFromNoOp,
  detectLikelyMergedStrategicPlanRow,
  findHoleSectionHeaders,
  segmentStrategicPlanSource,
  splitStrategicPlanHoleSections,
} from "./strategic-plan-segment";

const baseRow: StrategicPlanReviewRow = {
  clientKey: "row-1",
  included: true,
  hole_number: 1,
  area: "green_complex",
  recommendation_text: "Expand the green to the original back edge.",
  rationale: null,
  source_excerpt: "Expand the green to the original back edge.",
  grounding: "verified",
  validation_flags: [],
};

test("content hash is stable and independent of batch identity", () => {
  const a = strategicPlanRecommendationContentHash(baseRow);
  const b = strategicPlanRecommendationContentHash({
    ...baseRow,
    recommendation_text: "  EXPAND the green to the original back edge.  ",
  });
  assert.equal(a, b);
});

test("same recommendation can retain its hash across different batch IDs", () => {
  const hash = strategicPlanRecommendationContentHash(baseRow);
  const batches = [
    { importBatchId: crypto.randomUUID(), hash },
    { importBatchId: crypto.randomUUID(), hash },
  ];
  assert.notEqual(batches[0].importBatchId, batches[1].importBatchId);
  assert.equal(batches[0].hash, batches[1].hash);
});

test("duplicate included review rows fail before apply", () => {
  assert.throws(
    () =>
      prepareIncludedRecommendations([
        baseRow,
        { ...baseRow, clientKey: "row-2" },
      ]),
    /identical normalized content/
  );
});

test("global ordering follows reviewed array after edits and deletion", () => {
  const rows = [
    { ...baseRow, clientKey: "a", hole_number: 6 },
    {
      ...baseRow,
      clientKey: "deleted",
      included: false,
      hole_number: 1,
      recommendation_text: "Deleted row",
    },
    {
      ...baseRow,
      clientKey: "b",
      hole_number: 2,
      recommendation_text: "Second reviewed recommendation",
    },
  ] as StrategicPlanReviewRow[];
  const prepared = prepareIncludedRecommendations(rows);
  assert.deepEqual(
    prepared.map((row) => [row.clientKey, row.source_order]),
    [
      ["a", 0],
      ["b", 1],
    ]
  );
});

test("source excerpt grounding flags unsupported excerpts", () => {
  const source =
    "Hole 3: Expand the front-left portion of the green by six feet.";
  assert.equal(
    sourceExcerptGrounding(
      source,
      "Expand the front-left portion of the green by six feet."
    ),
    "verified"
  );
  assert.equal(
    sourceExcerptGrounding(source, "Install a new irrigation lake."),
    "questionable"
  );
});

test("invalid document status transitions are rejected", () => {
  assert.equal(
    canFinalizeStrategicPlanDocument({
      document_status: "under_review",
      import_review_stage: "in_review",
    }),
    true
  );
  assert.equal(
    canFinalizeStrategicPlanDocument({
      document_status: "approved",
      import_review_stage: "in_review",
    }),
    false
  );
  assert.equal(
    canFinalizeStrategicPlanDocument({
      document_status: "under_review",
      import_review_stage: "text_extracted",
    }),
    false
  );
});

test("tampered review sessions fail schema validation", () => {
  const result = strategicPlanReviewSessionSchema.safeParse({
    documentId: "not-a-uuid",
    importBatchId: crypto.randomUUID(),
    documentTitle: "Plan",
    sourceFilename: "plan.pdf",
    extractedAt: new Date().toISOString(),
    recommendations: [{ ...baseRow, hole_number: 19 }],
  });
  assert.equal(result.success, false);
});

test("malformed PDFs and empty extracted text are rejected", async () => {
  await assert.rejects(
    extractStrategicPlanPdfText(new TextEncoder().encode("not a pdf")),
    /not a valid PDF/
  );
  assert.throws(
    () => normalizeStrategicPlanExtractedText(" \n\t "),
    /No text could be extracted/
  );
});

test("PDF text extraction preserves caller bytes for source hashing", async () => {
  const pdfPath =
    process.env.STRATEGIC_PLAN_STEP8_PDF ??
    "/Users/tclserver/Library/CloudStorage/Dropbox-TCLPartners/Ryan Caton/Green committee/Strategic committee notes holes 1-4[99][44].pdf";
  if (!fs.existsSync(pdfPath)) return;
  const bytes = new Uint8Array(fs.readFileSync(pdfPath));
  const hashBefore = strategicPlanSourceHash(bytes);
  await extractStrategicPlanPdfText(bytes);
  assert.equal(strategicPlanSourceHash(bytes), hashBefore);
});

test("ingest cleanup removes upload when files insert fails", async () => {
  const calls: string[] = [];
  await assert.rejects(
    runStrategicPlanIngestOperations({
      upload: async () => void calls.push("upload"),
      insertFile: async () => {
        calls.push("insertFile");
        throw new Error("files insert failed");
      },
      insertDocument: async () => void calls.push("insertDocument"),
      deleteFile: async () => void calls.push("deleteFile"),
      deleteUpload: async () => void calls.push("deleteUpload"),
    }),
    /files insert failed/
  );
  assert.deepEqual(calls, ["upload", "insertFile", "deleteUpload"]);
});

test("ingest cleanup removes files row and upload when document insert fails", async () => {
  const calls: string[] = [];
  await assert.rejects(
    runStrategicPlanIngestOperations({
      upload: async () => void calls.push("upload"),
      insertFile: async () => {
        calls.push("insertFile");
        return "file-id";
      },
      insertDocument: async () => {
        calls.push("insertDocument");
        throw new Error("document insert failed");
      },
      deleteFile: async () => void calls.push("deleteFile"),
      deleteUpload: async () => void calls.push("deleteUpload"),
    }),
    /document insert failed/
  );
  assert.deepEqual(calls, [
    "upload",
    "insertFile",
    "insertDocument",
    "deleteFile",
    "deleteUpload",
  ]);
});

test("no-op strategic plan bullets are excluded from recommendation text", () => {
  assert.equal(
    isNoOpStrategicPlanRecommendation("Nothing recommended at this time."),
    true
  );
  assert.equal(
    isNoOpStrategicPlanRecommendation("Move fairway mowing line to the left."),
    false
  );
});

test("ingest does not clean up when storage upload itself fails", async () => {
  const calls: string[] = [];
  await assert.rejects(
    runStrategicPlanIngestOperations({
      upload: async () => {
        calls.push("upload");
        throw new Error("upload failed");
      },
      insertFile: async () => "file-id",
      insertDocument: async () => undefined,
      deleteFile: async () => void calls.push("deleteFile"),
      deleteUpload: async () => void calls.push("deleteUpload"),
    }),
    /upload failed/
  );
  assert.deepEqual(calls, ["upload"]);
});

test("hole section headers ignore inline hole references", () => {
  const text = [
    "Hole 13 Tee Complex • Sand cap black tee.",
    "Tree Management • Like mentioned in hole 12 notes, remove trees.",
    "Hole 14 Tee complex • Expand blue/black tee to combine with green tee on hole 12.",
    "Fairway Complex • (See tree management section)",
    "Green Complex • Mow down behind green.",
    "Cart Path • Remove cart path.",
    "Tree Management • Remove 12 trees between green and red tees.",
    "Hole 15 Tee complex • Make all tees one level.",
  ].join(" ");

  const headers = findHoleSectionHeaders(text);
  assert.deepEqual(
    headers.map((h) => h.hole),
    [13, 14, 15]
  );

  const sections = splitStrategicPlanHoleSections(text);
  const hole14 = sections.get(14) ?? "";
  assert.match(hole14, /Expand blue\/black tee/);
  assert.match(hole14, /Fairway Complex/);
  assert.match(hole14, /Green Complex/);
  assert.match(hole14, /Cart Path/);
  assert.match(hole14, /Remove 12 trees/);
  assert.doesNotMatch(hole14, /Make all tees one level/);
});

test("no-op language does not consume the following area heading", () => {
  const { residual, detachedHeading } = detachTrailingAreaHeadingFromNoOp(
    "Nothing recommended at this time. Tree Management"
  );
  assert.equal(residual.toLowerCase().includes("nothing recommended"), true);
  assert.equal(detachedHeading?.toLowerCase().includes("tree"), true);

  const segments = segmentStrategicPlanSource(
    "Hole 18 Tee Complex • Nothing recommended at this time. Tree Management • Remove one cedar behind green."
  );
  const hole18 = segments.find((h) => h.hole_number === 18);
  assert.ok(hole18);
  const teeBullets = hole18!.areas.find((a) => a.area === "tee_complex")?.bullets ?? [];
  const treeBullets =
    hole18!.areas.find((a) => a.area === "tree_management")?.bullets ?? [];
  assert.equal(
    teeBullets.every((b) => b.isNoOp),
    true
  );
  assert.equal(treeBullets.some((b) => !b.isNoOp && /cedar/i.test(b.text)), true);
});

test("likely merged detection flags multi-action semicolon rows", () => {
  const reasons = detectLikelyMergedStrategicPlanRow(
    {
      recommendation_text:
        "Remove twelve trees between green and red tees; remove grouping of cedars to the right of fairway; remove deciduous tree before bunker.",
      source_excerpt:
        "Remove 12 trees between green and red tees. Remove grouping of cedars. Remove deciduous tree.",
    },
    "Hole 14 Tee complex • x Tree Management • Remove 12 trees between green and red tees. • Remove grouping of cedars to the right of fairway/rough. • Remove deciduous tree right before fairway bunker."
  );
  assert.ok(reasons.includes("multiple_semicolon_imperatives"));
  assert.ok(reasons.includes("multiple_unrelated_locations_or_tree_groups"));
});

