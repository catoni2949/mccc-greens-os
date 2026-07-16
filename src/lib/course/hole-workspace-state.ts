import {
  STRATEGIC_PLAN_AREAS,
  type StrategicPlanArea,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";

/** Must stay aligned with FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT. */
export const COURSE_HOLE_4_EXPECTED_COUNT = 10;

export const COURSE_AREA_LABELS: Record<StrategicPlanArea, string> = {
  tee_complex: "Tee complex",
  fairway_complex: "Fairway complex",
  green_complex: "Green complex",
  tree_management: "Tree management",
  cart_path: "Cart path",
  rough_area: "Rough area",
  general: "General",
};

export type CourseAreaFilter = "all" | StrategicPlanArea;

/** Serializable Hole recommendation passed from server to client. */
export type CourseHoleRecommendation = {
  id: string;
  clientKey: string;
  reviewOrder: number;
  holeNumber: number;
  area: StrategicPlanArea;
  recommendationText: string;
  rationale: string | null;
  sourceExcerpt: string | null;
  included: boolean;
  grounding: "verified" | "questionable";
  /** 1-based position among Hole recommendations in source order. */
  holePosition: number;
};

export type CourseHoleWorkspaceProps = {
  holeNumber: number;
  recommendations: CourseHoleRecommendation[];
  snapshotLabel: string;
  totalSnapshotCount: number;
  advancedReviewHref: string;
  mapsApiKey: string | null;
  cameraStatus: "configured" | "unconfigured";
  camera:
    | {
        lat: number;
        lng: number;
        zoom: number;
        heading: number | null;
        tilt: number | null;
      }
    | null;
};

export function assertHole4RecommendationCount(
  recommendations: readonly CourseHoleRecommendation[]
): void {
  if (recommendations.length !== COURSE_HOLE_4_EXPECTED_COUNT) {
    throw new Error(
      `Expected ${COURSE_HOLE_4_EXPECTED_COUNT} Hole 4 recommendations, got ${recommendations.length}.`
    );
  }
  for (const row of recommendations) {
    if (row.holeNumber !== 4) {
      throw new Error(`Expected Hole 4 recommendation, got hole ${row.holeNumber}.`);
    }
  }
}

export function serializeHoleRecommendations(
  rows: Array<{
    id: string;
    client_key: string;
    review_order: number;
    hole_number: number;
    area: StrategicPlanArea;
    recommendation_text: string;
    rationale: string | null;
    source_excerpt: string | null;
    included: boolean;
    grounding: "verified" | "questionable";
  }>
): CourseHoleRecommendation[] {
  const ordered = [...rows].sort((a, b) => a.review_order - b.review_order);
  return ordered.map((row, index) => ({
    id: row.id,
    clientKey: row.client_key,
    reviewOrder: row.review_order,
    holeNumber: row.hole_number,
    area: row.area,
    recommendationText: row.recommendation_text,
    rationale: row.rationale,
    sourceExcerpt: row.source_excerpt,
    included: row.included,
    grounding: row.grounding,
    holePosition: index + 1,
  }));
}

export function filterRecommendationsByArea(
  recommendations: readonly CourseHoleRecommendation[],
  filter: CourseAreaFilter
): CourseHoleRecommendation[] {
  if (filter === "all") return [...recommendations];
  return recommendations.filter((row) => row.area === filter);
}

export function countByArea(
  recommendations: readonly CourseHoleRecommendation[]
): Record<StrategicPlanArea, number> {
  const counts = Object.fromEntries(
    STRATEGIC_PLAN_AREAS.map((area) => [area, 0])
  ) as Record<StrategicPlanArea, number>;
  for (const row of recommendations) {
    counts[row.area] += 1;
  }
  return counts;
}

export function areasWithCounts(
  recommendations: readonly CourseHoleRecommendation[]
): Array<{ area: StrategicPlanArea; label: string; count: number }> {
  const counts = countByArea(recommendations);
  return STRATEGIC_PLAN_AREAS.filter((area) => counts[area] > 0).map((area) => ({
    area,
    label: COURSE_AREA_LABELS[area],
    count: counts[area],
  }));
}

export function resolveSelectedId(
  filtered: readonly CourseHoleRecommendation[],
  selectedId: string | null
): string | null {
  if (filtered.length === 0) return null;
  if (selectedId && filtered.some((row) => row.id === selectedId)) {
    return selectedId;
  }
  return filtered[0].id;
}

export function findRecommendation(
  recommendations: readonly CourseHoleRecommendation[],
  id: string | null
): CourseHoleRecommendation | null {
  if (!id) return null;
  return recommendations.find((row) => row.id === id) ?? null;
}

export function selectAdjacentRecommendationId(
  filtered: readonly CourseHoleRecommendation[],
  selectedId: string | null,
  direction: "next" | "previous"
): string | null {
  if (filtered.length === 0) return null;
  const currentId = resolveSelectedId(filtered, selectedId);
  if (!currentId) return null;
  const index = filtered.findIndex((row) => row.id === currentId);
  if (index < 0) return filtered[0].id;
  if (direction === "next") {
    return filtered[(index + 1) % filtered.length].id;
  }
  return filtered[(index - 1 + filtered.length) % filtered.length].id;
}

/** Read-only workspace contract — no mutation/editing surface. */
export type CourseWorkspaceCapabilities = {
  canEditRecommendations: false;
  canApplyStrategicPlan: false;
  canPromoteRecommendations: false;
  dataSource: "frozen_review_snapshot";
};

export const COURSE_WORKSPACE_CAPABILITIES: CourseWorkspaceCapabilities = {
  canEditRecommendations: false,
  canApplyStrategicPlan: false,
  canPromoteRecommendations: false,
  dataSource: "frozen_review_snapshot",
};
