"use client";

import { COURSE_AREA_LABELS } from "@/lib/course/hole-workspace-state";
import type { CourseHoleRecommendation } from "@/lib/course/hole-workspace-state";

export function CourseInspector({
  recommendation,
  filteredCount,
  presentation = false,
}: {
  recommendation: CourseHoleRecommendation | null;
  filteredCount: number;
  presentation?: boolean;
}) {
  if (!recommendation) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-stone-500">
        {filteredCount === 0
          ? "No recommendations match this category."
          : "Select a recommendation to inspect."}
      </div>
    );
  }

  return (
    <article
      className={
        presentation
          ? "flex min-h-0 flex-1 flex-col gap-4 overflow-auto"
          : "flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4"
      }
      aria-live="polite"
    >
      <header className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-stone-500">
          Hole {recommendation.holeNumber} · Position {recommendation.holePosition} ·
          Review order {recommendation.reviewOrder}
        </p>
        <h2
          className={
            presentation
              ? "text-[clamp(1.5rem,3.5vw,2.75rem)] font-semibold leading-tight tracking-tight text-stone-50"
              : "text-base font-semibold leading-snug text-stone-900"
          }
        >
          {recommendation.recommendationText}
        </h2>
        <p
          className={
            presentation
              ? "text-[clamp(0.95rem,1.6vw,1.2rem)] text-stone-300"
              : "text-sm text-stone-600"
          }
        >
          {COURSE_AREA_LABELS[recommendation.area]}
          {recommendation.grounding === "questionable" ? " · Grounding questionable" : ""}
        </p>
      </header>

      {recommendation.rationale ? (
        <section className="space-y-1">
          <h3
            className={
              presentation
                ? "text-xs font-semibold uppercase tracking-[0.08em] text-stone-400"
                : "text-[11px] font-semibold uppercase tracking-[0.06em] text-stone-500"
            }
          >
            Rationale
          </h3>
          <p
            className={
              presentation
                ? "text-[clamp(1rem,1.8vw,1.35rem)] leading-relaxed text-stone-200"
                : "text-sm leading-relaxed text-stone-700"
            }
          >
            {recommendation.rationale}
          </p>
        </section>
      ) : null}

      {recommendation.sourceExcerpt ? (
        <section className="space-y-1">
          <h3
            className={
              presentation
                ? "text-xs font-semibold uppercase tracking-[0.08em] text-stone-400"
                : "text-[11px] font-semibold uppercase tracking-[0.06em] text-stone-500"
            }
          >
            Source excerpt
          </h3>
          <blockquote
            className={
              presentation
                ? "border-l-[3px] border-emerald-600 pl-4 text-[clamp(0.95rem,1.5vw,1.2rem)] leading-relaxed text-stone-400"
                : "border-l-2 border-emerald-700/40 pl-3 text-sm leading-relaxed text-stone-600"
            }
          >
            {recommendation.sourceExcerpt}
          </blockquote>
        </section>
      ) : null}
    </article>
  );
}
