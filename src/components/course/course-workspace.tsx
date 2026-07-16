"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import {
  COURSE_WORKSPACE_CAPABILITIES,
  areasWithCounts,
  filterRecommendationsByArea,
  findRecommendation,
  resolveSelectedId,
  selectAdjacentRecommendationId,
  type CourseAreaFilter,
  type CourseHoleRecommendation,
  type CourseHoleWorkspaceProps,
} from "@/lib/course/hole-workspace-state";
import { resolveCourseMapBootstrap } from "@/lib/course/hole-4-camera";
import { CourseCategoryFilter } from "@/components/course/course-category-filter";
import { CourseInspector } from "@/components/course/course-inspector";
import {
  CourseMap,
  CourseMapMissingCameraFallback,
  CourseMapMissingKeyFallback,
  type EffectiveCameraValues,
} from "@/components/course/course-map";
import styles from "./course-workspace.module.css";

function RecommendationNav({
  onPrevious,
  onNext,
  label,
  dense = false,
}: {
  onPrevious: () => void;
  onNext: () => void;
  label: string;
  dense?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onPrevious}
        className={
          dense
            ? "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
            : "inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 text-sm text-stone-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
        }
        aria-label="Previous recommendation"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        {!dense ? <span>Prev</span> : null}
      </button>
      <span className="min-w-0 flex-1 truncate text-center text-xs text-stone-500">
        {label}
      </span>
      <button
        type="button"
        onClick={onNext}
        className={
          dense
            ? "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
            : "inline-flex h-9 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 text-sm text-stone-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
        }
        aria-label="Next recommendation"
      >
        {!dense ? <span>Next</span> : null}
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function DevCameraCalibration({
  values,
}: {
  values: EffectiveCameraValues | null;
}) {
  if (process.env.NODE_ENV === "production") return null;

  const payload = values
    ? {
        NEXT_PUBLIC_COURSE_HOLE_4_LAT: String(values.lat),
        NEXT_PUBLIC_COURSE_HOLE_4_LNG: String(values.lng),
        NEXT_PUBLIC_COURSE_HOLE_4_ZOOM: String(values.zoom),
        NEXT_PUBLIC_COURSE_HOLE_4_HEADING: String(values.heading),
        NEXT_PUBLIC_COURSE_HOLE_4_TILT: String(values.tilt),
      }
    : null;

  async function copy() {
    if (!payload) return;
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
  }

  return (
    <details className="rounded-lg border border-dashed border-amber-300/80 bg-amber-50/80 p-2 text-[11px] text-amber-950">
      <summary className="cursor-pointer font-semibold">
        Dev camera calibration
      </summary>
      <p className="mt-1 text-amber-900/80">
        Effective values from the live map. Not persisted to Supabase.
      </p>
      {payload ? (
        <pre className="mt-2 overflow-auto rounded bg-white/80 p-2 text-[10px] leading-relaxed">
          {JSON.stringify(payload, null, 2)}
        </pre>
      ) : (
        <p className="mt-2 text-amber-900/70">Waiting for map idle…</p>
      )}
      <button
        type="button"
        disabled={!payload}
        onClick={() => void copy()}
        className="mt-2 rounded-md border border-amber-300 bg-white px-2 py-1 font-medium disabled:opacity-50"
      >
        Copy env values
      </button>
    </details>
  );
}

export function CourseHoleWorkspace(props: CourseHoleWorkspaceProps) {
  const {
    holeNumber,
    recommendations,
    snapshotLabel,
    totalSnapshotCount,
    advancedReviewHref,
  } = props;

  const [areaFilter, setAreaFilter] = useState<CourseAreaFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    recommendations[0]?.id ?? null
  );
  const [presentationOpen, setPresentationOpen] = useState(false);
  const [cssFullscreen, setCssFullscreen] = useState(false);
  const [effectiveCamera, setEffectiveCamera] =
    useState<EffectiveCameraValues | null>(null);
  const presentationRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(
    () => filterRecommendationsByArea(recommendations, areaFilter),
    [recommendations, areaFilter]
  );
  const areaOptions = useMemo(
    () => areasWithCounts(recommendations),
    [recommendations]
  );
  const activeId = resolveSelectedId(filtered, selectedId);
  const selected = findRecommendation(recommendations, activeId);

  const onFilterChange = useCallback(
    (next: CourseAreaFilter) => {
      setAreaFilter(next);
      const nextFiltered = filterRecommendationsByArea(recommendations, next);
      setSelectedId((current) => resolveSelectedId(nextFiltered, current));
    },
    [recommendations]
  );

  const goAdjacent = useCallback(
    (direction: "next" | "previous") => {
      setSelectedId((current) =>
        selectAdjacentRecommendationId(filtered, current, direction)
      );
    },
    [filtered]
  );

  const mapBootstrap = resolveCourseMapBootstrap({
    apiKey: props.mapsApiKey,
    camera:
      props.cameraStatus === "configured" && props.camera
        ? {
            status: "configured",
            center: { lat: props.camera.lat, lng: props.camera.lng },
            zoom: props.camera.zoom,
            heading: props.camera.heading,
            tilt: props.camera.tilt,
          }
        : { status: "unconfigured", reason: "verified_coordinates_unavailable" },
  });

  const closePresentation = useCallback(async () => {
    setPresentationOpen(false);
    setCssFullscreen(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
  }, []);

  const openPresentation = useCallback(async () => {
    setPresentationOpen(true);
  }, []);

  useEffect(() => {
    if (!presentationOpen || !presentationRef.current) return;
    const node = presentationRef.current;
    let cancelled = false;

    async function enter() {
      try {
        if (node.requestFullscreen) {
          await node.requestFullscreen();
          if (!cancelled) setCssFullscreen(false);
          return;
        }
      } catch {
        // fall through to CSS fullscreen
      }
      if (!cancelled) setCssFullscreen(true);
    }

    void enter();

    function onFullscreenChange() {
      if (!document.fullscreenElement) {
        setPresentationOpen(false);
        setCssFullscreen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        void closePresentation();
      } else if (event.key === "ArrowRight") {
        goAdjacent("next");
      } else if (event.key === "ArrowLeft") {
        goAdjacent("previous");
      }
    }

    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelled = true;
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [presentationOpen, closePresentation, goAdjacent]);

  const navLabel =
    selected && filtered.length > 0
      ? `${filtered.findIndex((row) => row.id === selected.id) + 1} of ${filtered.length}`
      : `0 of ${filtered.length}`;

  void COURSE_WORKSPACE_CAPABILITIES;

  return (
    <div className={styles.workspace}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={styles.badge}>{snapshotLabel}</span>
            <span className="text-xs text-stone-500">
              {recommendations.length} of {totalSnapshotCount} snapshot rows
            </span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-stone-900 md:text-2xl">
            Hole {holeNumber}
          </h1>
          <p className="text-sm text-stone-500">
            Frozen review recommendations in source order. No map annotations —
            geometry is not verified yet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={advancedReviewHref}
            className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 no-underline hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
          >
            Advanced review
          </Link>
          <button
            type="button"
            onClick={() => void openPresentation()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden />
            Present
          </button>
        </div>
      </header>

      <div className={styles.split}>
        <section className={styles.mapPane} aria-label="Hole map">
          {mapBootstrap.status === "missing_key" ? (
            <CourseMapMissingKeyFallback />
          ) : mapBootstrap.status === "missing_camera" ? (
            <CourseMapMissingCameraFallback />
          ) : (
            <div className="flex h-full min-h-[220px] flex-col">
              <div className="min-h-0 flex-1">
                <CourseMap
                  apiKey={mapBootstrap.apiKey}
                  camera={mapBootstrap.camera}
                  onEffectiveCamera={setEffectiveCamera}
                />
              </div>
              <div className="border-t border-stone-200/80 p-2">
                <DevCameraCalibration values={effectiveCamera} />
              </div>
            </div>
          )}
        </section>

        <section className={styles.inspectorPane} aria-label="Recommendation inspector">
          <div className="space-y-3 border-b border-stone-200/80 p-3">
            <CourseCategoryFilter
              totalCount={recommendations.length}
              areas={areaOptions}
              value={areaFilter}
              onChange={onFilterChange}
            />
            <RecommendationNav
              onPrevious={() => goAdjacent("previous")}
              onNext={() => goAdjacent("next")}
              label={navLabel}
            />
            <ul className="max-h-36 space-y-1 overflow-auto md:max-h-44">
              {filtered.map((row: CourseHoleRecommendation) => {
                const active = row.id === activeId;
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(row.id)}
                      className={
                        active
                          ? "w-full rounded-lg bg-emerald-800/10 px-2.5 py-2 text-left text-xs font-medium text-emerald-950 ring-1 ring-emerald-800/20"
                          : "w-full rounded-lg px-2.5 py-2 text-left text-xs text-stone-700 hover:bg-stone-100"
                      }
                    >
                      <span className="mr-1.5 tabular-nums text-stone-400">
                        {row.holePosition}.
                      </span>
                      {row.recommendationText}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <CourseInspector
            recommendation={selected}
            filteredCount={filtered.length}
          />
        </section>
      </div>

      {presentationOpen ? (
        <div
          ref={presentationRef}
          className={styles.presentationRoot}
          style={
            cssFullscreen
              ? { position: "fixed", inset: 0, zIndex: 80 }
              : undefined
          }
          role="dialog"
          aria-modal="true"
          aria-label="Hole presentation"
        >
          <div className={styles.presentationStage}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={styles.presentationEyebrow}>
                  Hole {holeNumber} · {snapshotLabel}
                </p>
                <p className={styles.presentationMeta}>
                  Category filter: {areaFilter === "all" ? "All" : areaFilter} ·{" "}
                  {navLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void closePresentation()}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-stone-100 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                aria-label="Close presentation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className={styles.presentationBody}>
              <CourseCategoryFilter
                totalCount={recommendations.length}
                areas={areaOptions}
                value={areaFilter}
                onChange={onFilterChange}
                compact
              />
              <CourseInspector
                recommendation={selected}
                filteredCount={filtered.length}
                presentation
              />
            </div>

            <div className={styles.presentationControls}>
              <RecommendationNav
                onPrevious={() => goAdjacent("previous")}
                onNext={() => goAdjacent("next")}
                label={navLabel}
              />
              <p className="text-xs text-stone-400">
                Esc to close · arrow keys to navigate
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
