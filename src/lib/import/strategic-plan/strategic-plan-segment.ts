import {
  STRATEGIC_PLAN_AREAS,
  isNoOpStrategicPlanRecommendation,
  type StrategicPlanArea,
  type StrategicPlanReviewRow,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";

export type StrategicPlanSourceBullet = {
  hole_number: number;
  area: StrategicPlanArea;
  text: string;
  isNoOp: boolean;
};

export type StrategicPlanAreaSegment = {
  hole_number: number;
  area: StrategicPlanArea;
  rawText: string;
  bullets: StrategicPlanSourceBullet[];
};

export type StrategicPlanHoleSegment = {
  hole_number: number;
  rawText: string;
  areas: StrategicPlanAreaSegment[];
};

const AREA_PATTERNS: { area: StrategicPlanArea; pattern: RegExp }[] = [
  { area: "tee_complex", pattern: /^Tee\s+[Cc]omplex$/ },
  { area: "fairway_complex", pattern: /^Fairway\s+[Cc]omplex$/ },
  { area: "green_complex", pattern: /^Green\s+[Cc]omplex$/ },
  { area: "cart_path", pattern: /^Cart\s+[Pp]ath$/ },
  { area: "tree_management", pattern: /^Tree\s+[Mm]anagement$/ },
  { area: "rough_area", pattern: /^Rough\s+(?:[Aa]rea|[Cc]omplex)$/ },
];

/** Hole section headers only — not inline references like "mentioned in hole 12 notes". */
export const HOLE_SECTION_HEADER_RE =
  /Hole\s+(\d{1,2})\s+(?=Tee\s+[Cc]omplex|Fairway\s+[Cc]omplex|Green\s+[Cc]omplex|Cart\s+[Pp]ath|Tree\s+[Mm]anagement|Rough\b)/g;

/**
 * Area section headings appear as title-like labels immediately before a bullet marker.
 * Do not match mid-sentence phrases such as "behind green complex" or "tree management list".
 * Do not treat cross-refs like "See Tree management •" as a new area heading.
 */
const AREA_HEADING_RE =
  /(?<![Ss]ee\s)\b(Tee\s+[Cc]omplex|Fairway\s+[Cc]omplex|Green\s+[Cc]omplex|Cart\s+[Pp]ath|Tree\s+[Mm]anagement|Rough\s+(?:[Aa]rea|[Cc]omplex))\s*(?=•)/g;

const CROSS_REF_ONLY_RE =
  /^(?:see(?:\s+tree\s+management(?:\s+section)?)?|\(?\s*see\s+tree\s+management(?:\s+section)?\s*\)?)\s*\.?$/i;

const IMPERATIVE_START_RE =
  /\b(?:add|remove|expand|move|create|build|level|lower|raise|regrade|reshape|resurface|reroute|replace|mow|delete|combine|shrink|soften|flatten|flaten|sand\s+cap|sod|install|enlarge|improve|straighten|cap)\b/i;

export function mapStrategicPlanAreaHeading(
  heading: string
): StrategicPlanArea | null {
  const trimmed = heading.trim();
  for (const { area, pattern } of AREA_PATTERNS) {
    if (pattern.test(trimmed)) {
      return area;
    }
  }
  return null;
}

export function findHoleSectionHeaders(
  sourceText: string
): { hole: number; index: number }[] {
  const headers: { hole: number; index: number }[] = [];
  for (const match of Array.from(sourceText.matchAll(HOLE_SECTION_HEADER_RE))) {
    const hole = Number(match[1]);
    if (hole < 1 || hole > 18) continue;
    headers.push({ hole, index: match.index ?? 0 });
  }
  return headers;
}

export function splitStrategicPlanHoleSections(
  sourceText: string
): Map<number, string> {
  const headers = findHoleSectionHeaders(sourceText);
  const sections = new Map<number, string>();
  for (let i = 0; i < headers.length; i++) {
    const { hole, index } = headers[i];
    const end = headers[i + 1]?.index ?? sourceText.length;
    // Later duplicate headers for the same hole overwrite earlier (should not happen).
    sections.set(hole, sourceText.slice(index, end).trim());
  }
  return sections;
}

/**
 * Strip a leading no-op clause when an area heading immediately follows
 * (e.g. "Nothing recommended at this time. Tree Management").
 */
export function detachTrailingAreaHeadingFromNoOp(text: string): {
  residual: string;
  detachedHeading: string | null;
} {
  const match = text.match(
    /^(nothing(?:\s+recommended)?(?:\s+at\s+this\s+time)?|nothing\s+currently|no\s+recommendation(?:s)?(?:\s+at\s+this\s+time)?|none\s+at\s+this\s+time)\b[.!]?\s*(Tee\s+[Cc]omplex|Fairway\s+[Cc]omplex|Green\s+[Cc]omplex|Cart\s+[Pp]ath|Tree\s+[Mm]anagement|Rough\s+(?:[Aa]rea|[Cc]omplex))\b([\s\S]*)$/i
  );
  if (!match) return { residual: text, detachedHeading: null };
  return {
    residual: match[1].trim(),
    detachedHeading: match[2],
  };
}

function stripLeadingAreaHeading(text: string): string {
  return text
    .replace(
      /^(?:Tee\s+[Cc]omplex|Fairway\s+[Cc]omplex|Green\s+[Cc]omplex|Cart\s+[Pp]ath|Tree\s+[Mm]anagement|Rough\s+(?:[Aa]rea|[Cc]omplex))\s*/,
      ""
    )
    .trim();
}

export function splitAreaBodyIntoBullets(areaBody: string): string[] {
  const cleaned = stripLeadingAreaHeading(areaBody).trim();
  if (!cleaned) return [];

  // Preserve source bullet granularity. Do not invent splits from sentence boundaries.
  const parts = cleaned.includes("•")
    ? cleaned.split("•")
    : [cleaned];

  const bullets: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const { residual } = detachTrailingAreaHeadingFromNoOp(trimmed);
    if (residual) bullets.push(residual.replace(/\s+/g, " ").trim());
  }
  return bullets.filter(Boolean);
}

function splitHoleIntoAreaBodies(
  holeText: string
): { area: StrategicPlanArea; body: string }[] {
  const withoutHolePrefix = holeText.replace(
    /^Hole\s+\d{1,2}\s+/i,
    ""
  );
  const matches = Array.from(withoutHolePrefix.matchAll(AREA_HEADING_RE));
  if (matches.length === 0) {
    return [{ area: "general", body: withoutHolePrefix.trim() }];
  }

  const areas: { area: StrategicPlanArea; body: string }[] = [];
  for (let i = 0; i < matches.length; i++) {
    const heading = matches[i][0];
    const area = mapStrategicPlanAreaHeading(heading) ?? "general";
    const start = (matches[i].index ?? 0) + heading.length;
    const end = matches[i + 1]?.index ?? withoutHolePrefix.length;
    const body = withoutHolePrefix.slice(start, end).trim();
    areas.push({ area, body });
  }
  return areas;
}

export function isCrossReferenceOnlyBullet(text: string): boolean {
  return CROSS_REF_ONLY_RE.test(text.trim());
}

export function isExcludableStrategicPlanBullet(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return true;
  if (isNoOpStrategicPlanRecommendation(normalized)) return true;
  if (isCrossReferenceOnlyBullet(normalized)) return true;
  const { residual } = detachTrailingAreaHeadingFromNoOp(normalized);
  if (residual !== normalized && isNoOpStrategicPlanRecommendation(residual)) {
    return true;
  }
  return false;
}

export function segmentStrategicPlanSource(
  sourceText: string
): StrategicPlanHoleSegment[] {
  const holeSections = splitStrategicPlanHoleSections(sourceText);
  const holes: StrategicPlanHoleSegment[] = [];

  for (let hole = 1; hole <= 18; hole++) {
    const rawText = holeSections.get(hole) ?? "";
    if (!rawText) {
      holes.push({ hole_number: hole, rawText: "", areas: [] });
      continue;
    }

    const areaBodies = splitHoleIntoAreaBodies(rawText);
    const areas: StrategicPlanAreaSegment[] = areaBodies.map(({ area, body }) => {
      const bulletTexts = splitAreaBodyIntoBullets(`${areaLabel(area)} ${body}`);
      const bullets: StrategicPlanSourceBullet[] = bulletTexts.map((text) => ({
        hole_number: hole,
        area,
        text,
        isNoOp: isExcludableStrategicPlanBullet(text),
      }));
      return { hole_number: hole, area, rawText: body, bullets };
    });

    holes.push({ hole_number: hole, rawText, areas });
  }

  return holes;
}

function areaLabel(area: StrategicPlanArea): string {
  switch (area) {
    case "tee_complex":
      return "Tee Complex";
    case "fairway_complex":
      return "Fairway Complex";
    case "green_complex":
      return "Green Complex";
    case "cart_path":
      return "Cart Path";
    case "tree_management":
      return "Tree Management";
    case "rough_area":
      return "Rough Area";
    default:
      return "General";
  }
}

export function listActionableStrategicPlanBullets(
  sourceText: string
): StrategicPlanSourceBullet[] {
  return segmentStrategicPlanSource(sourceText)
    .flatMap((hole) => hole.areas.flatMap((area) => area.bullets))
    .filter((bullet) => !bullet.isNoOp);
}

export function estimateActionableStrategicPlanBulletCount(
  sourceText: string
): number {
  return listActionableStrategicPlanBullets(sourceText).length;
}

export function formatStrategicPlanSegmentsForExtraction(
  holes: StrategicPlanHoleSegment[]
): string {
  const lines: string[] = [];
  for (const hole of holes) {
    if (!hole.rawText) continue;
    lines.push(`### Hole ${hole.hole_number}`);
    for (const area of hole.areas) {
      lines.push(`#### Area: ${area.area}`);
      const actionable = area.bullets.filter((b) => !b.isNoOp);
      if (actionable.length === 0) {
        lines.push("- (no actionable bullets)");
        continue;
      }
      actionable.forEach((bullet, index) => {
        lines.push(`${index + 1}. ${bullet.text}`);
      });
    }
    lines.push("");
  }
  return lines.join("\n");
}

export type LikelyMergedReason =
  | "multiple_bullet_markers"
  | "multiple_semicolon_imperatives"
  | "long_excerpt_spans_multiple_bullets"
  | "multiple_unrelated_locations_or_tree_groups";

export function detectLikelyMergedStrategicPlanRow(
  row: Pick<
    StrategicPlanReviewRow,
    "recommendation_text" | "source_excerpt"
  >,
  sourceText: string
): LikelyMergedReason[] {
  const reasons: LikelyMergedReason[] = [];
  const recommendation = row.recommendation_text.trim();
  const excerpt = (row.source_excerpt ?? "").trim();

  if ((recommendation.match(/•/g) ?? []).length >= 1) {
    reasons.push("multiple_bullet_markers");
  }
  if ((excerpt.match(/•/g) ?? []).length >= 1) {
    reasons.push("multiple_bullet_markers");
  }

  const semicolonChunks = recommendation
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
  if (
    semicolonChunks.length >= 2 &&
    semicolonChunks.filter((chunk) => IMPERATIVE_START_RE.test(chunk)).length >=
      2
  ) {
    reasons.push("multiple_semicolon_imperatives");
  }

  if (recommendation.length > 220 && excerpt) {
    const actionable = listActionableStrategicPlanBullets(sourceText);
    const excerptNorm = normalizeForCompare(excerpt);
    const overlapping = actionable.filter((bullet) => {
      const bulletNorm = normalizeForCompare(bullet.text);
      if (!bulletNorm || !excerptNorm) return false;
      return (
        excerptNorm.includes(bulletNorm) ||
        bulletNorm.includes(excerptNorm.slice(0, Math.min(60, excerptNorm.length)))
      );
    });
    if (overlapping.length >= 2) {
      reasons.push("long_excerpt_spans_multiple_bullets");
    }
  }

  const locationSignals = [
    /\btee\b/i,
    /\bfairway\b/i,
    /\bgreen\b/i,
    /\bcart\s*path\b/i,
    /\bbunker\b/i,
    /\brough\b/i,
  ].filter((re) => re.test(recommendation)).length;
  const treeGroupSignals = (
    recommendation.match(
      /\b(?:trees?|cedars?|firs?|maples?|deciduous|arborvitaes?)\b/gi
    ) ?? []
  ).length;
  const removeCount = (recommendation.match(/\bremove\b/gi) ?? []).length;
  if (
    (locationSignals >= 3 && semicolonChunks.length >= 2) ||
    (removeCount >= 2 && treeGroupSignals >= 2)
  ) {
    reasons.push("multiple_unrelated_locations_or_tree_groups");
  }

  return Array.from(new Set(reasons));
}

function normalizeForCompare(value: string): string {
  return value
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function applyLikelyMergedValidation(
  row: StrategicPlanReviewRow,
  sourceText: string
): StrategicPlanReviewRow {
  const reasons = detectLikelyMergedStrategicPlanRow(row, sourceText);
  if (reasons.length === 0) {
    return {
      ...row,
      validation_flags: row.validation_flags ?? [],
    };
  }
  return {
    ...row,
    grounding: "questionable",
    validation_flags: [
      ...(row.validation_flags ?? []),
      ...reasons.map((reason) => `likely_merged:${reason}`),
    ],
  };
}

export function assertStrategicPlanAreasCovered(): readonly StrategicPlanArea[] {
  return STRATEGIC_PLAN_AREAS;
}
