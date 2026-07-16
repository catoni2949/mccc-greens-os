import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resolveCourseMapBootstrap,
  resolveHole4CameraFromEnv,
} from "./hole-4-camera";
import {
  COURSE_HOLE_4_EXPECTED_COUNT,
  COURSE_WORKSPACE_CAPABILITIES,
  assertHole4RecommendationCount,
  areasWithCounts,
  filterRecommendationsByArea,
  resolveSelectedId,
  selectAdjacentRecommendationId,
  serializeHoleRecommendations,
  type CourseHoleRecommendation,
} from "./hole-workspace-state";
import { FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT } from "./review-snapshot-digest";

function sampleRows(): CourseHoleRecommendation[] {
  const areas = [
    "tee_complex",
    "tee_complex",
    "fairway_complex",
    "green_complex",
    "green_complex",
    "tree_management",
    "cart_path",
    "rough_area",
    "general",
    "fairway_complex",
  ] as const;

  return areas.map((area, index) => ({
    id: `id-${index}`,
    clientKey: `ck-${index}`,
    reviewOrder: 40 + index,
    holeNumber: 4,
    area,
    recommendationText: `Hole 4 recommendation ${index + 1}`,
    rationale: index % 2 === 0 ? `Rationale ${index + 1}` : null,
    sourceExcerpt: `Excerpt ${index + 1}`,
    included: true,
    grounding: "verified",
    holePosition: index + 1,
  }));
}

test("workspace receives exactly 10 Hole 4 rows", () => {
  assert.equal(COURSE_HOLE_4_EXPECTED_COUNT, FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT);
  const rows = sampleRows();
  assert.equal(rows.length, COURSE_HOLE_4_EXPECTED_COUNT);
  assert.doesNotThrow(() => assertHole4RecommendationCount(rows));
});

test("serializeHoleRecommendations preserves source review order", () => {
  const serialized = serializeHoleRecommendations(
    sampleRows()
      .slice()
      .reverse()
      .map((row) => ({
        id: row.id,
        client_key: row.clientKey,
        review_order: row.reviewOrder,
        hole_number: row.holeNumber,
        area: row.area,
        recommendation_text: row.recommendationText,
        rationale: row.rationale,
        source_excerpt: row.sourceExcerpt,
        included: row.included,
        grounding: row.grounding,
      }))
  );
  assert.equal(serialized.length, 10);
  for (let i = 1; i < serialized.length; i++) {
    assert.ok(serialized[i].reviewOrder > serialized[i - 1].reviewOrder);
  }
  assert.equal(serialized[0].holePosition, 1);
  assert.equal(serialized[9].holePosition, 10);
});

test("real taxonomy filtering and counts", () => {
  const rows = sampleRows();
  const areas = areasWithCounts(rows);
  assert.ok(areas.every((item) => item.count > 0));
  assert.ok(areas.some((item) => item.area === "tee_complex" && item.count === 2));
  const tees = filterRecommendationsByArea(rows, "tee_complex");
  assert.equal(tees.length, 2);
  assert.ok(tees.every((row) => row.area === "tee_complex"));
});

test("selection persists across filter changes used by normal and presentation layouts", () => {
  const rows = sampleRows();
  const greenId = rows.find((row) => row.area === "green_complex")!.id;
  const filteredAll = filterRecommendationsByArea(rows, "all");
  assert.equal(resolveSelectedId(filteredAll, greenId), greenId);

  const filteredGreen = filterRecommendationsByArea(rows, "green_complex");
  assert.equal(resolveSelectedId(filteredGreen, greenId), greenId);

  const filteredTee = filterRecommendationsByArea(rows, "tee_complex");
  assert.notEqual(resolveSelectedId(filteredTee, greenId), greenId);
  assert.equal(resolveSelectedId(filteredTee, greenId), filteredTee[0].id);
});

test("next and previous recommendation navigation wraps", () => {
  const rows = sampleRows();
  const filtered = filterRecommendationsByArea(rows, "all");
  const first = filtered[0].id;
  const second = filtered[1].id;
  const last = filtered[filtered.length - 1].id;

  assert.equal(selectAdjacentRecommendationId(filtered, first, "next"), second);
  assert.equal(selectAdjacentRecommendationId(filtered, first, "previous"), last);
  assert.equal(selectAdjacentRecommendationId(filtered, last, "next"), first);
});

test("map missing-key and missing-camera fallbacks", () => {
  assert.equal(
    resolveCourseMapBootstrap({
      apiKey: null,
      camera: { status: "unconfigured", reason: "verified_coordinates_unavailable" },
    }).status,
    "missing_key"
  );
  assert.equal(
    resolveCourseMapBootstrap({
      apiKey: "test-key",
      camera: { status: "unconfigured", reason: "verified_coordinates_unavailable" },
    }).status,
    "missing_camera"
  );
  const ready = resolveCourseMapBootstrap({
    apiKey: "test-key",
    camera: {
      status: "configured",
      center: { lat: 1, lng: 2 },
      zoom: 18,
      heading: null,
      tilt: null,
    },
  });
  assert.equal(ready.status, "ready");
});

test("hole camera stays unconfigured without inventing coordinates", () => {
  const camera = resolveHole4CameraFromEnv({});
  assert.equal(camera.status, "unconfigured");
  assert.equal(
    resolveHole4CameraFromEnv({ lat: "47.1", lng: "-122.1" }).status,
    "unconfigured"
  );
  const configured = resolveHole4CameraFromEnv({
    lat: "47.1",
    lng: "-122.1",
    zoom: "18",
    heading: "90",
  });
  assert.equal(configured.status, "configured");
  if (configured.status === "configured") {
    assert.equal(configured.center.lat, 47.1);
    assert.equal(configured.heading, 90);
  }
});

test("inspector remains usable without map (data contract independent of map bootstrap)", () => {
  const rows = sampleRows();
  const selected = resolveSelectedId(rows, rows[3].id);
  assert.ok(selected);
  const row = rows.find((item) => item.id === selected)!;
  assert.ok(row.recommendationText.length > 0);
  assert.ok(row.sourceExcerpt);
  assert.equal(
    resolveCourseMapBootstrap({
      apiKey: null,
      camera: { status: "unconfigured", reason: "verified_coordinates_unavailable" },
    }).status,
    "missing_key"
  );
});

test("unsupported hole handling is enforced by Hole 4 assertion helper", () => {
  const bad = sampleRows().map((row, index) =>
    index === 0 ? { ...row, holeNumber: 5 } : row
  );
  assert.throws(() => assertHole4RecommendationCount(bad), /Expected Hole 4/);
  assert.throws(
    () => assertHole4RecommendationCount(sampleRows().slice(0, 5)),
    /Expected 10 Hole 4/
  );
});

test("no mutation interface is exposed on workspace capabilities", () => {
  assert.equal(COURSE_WORKSPACE_CAPABILITIES.canEditRecommendations, false);
  assert.equal(COURSE_WORKSPACE_CAPABILITIES.canApplyStrategicPlan, false);
  assert.equal(COURSE_WORKSPACE_CAPABILITIES.canPromoteRecommendations, false);
  assert.equal(COURSE_WORKSPACE_CAPABILITIES.dataSource, "frozen_review_snapshot");
});
