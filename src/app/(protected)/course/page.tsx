import Link from "next/link";
import {
  FROZEN_REVIEW_EXPECTED_COUNT,
  FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT,
  getFrozenReviewSnapshot,
} from "@/lib/course/frozen-review-snapshot";

export default async function CourseMasterPlanPage() {
  const snapshot = await getFrozenReviewSnapshot();
  const hole4Count = snapshot.recommendations.filter((row) => row.hole_number === 4)
    .length;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-stone-200/80 bg-[linear-gradient(165deg,#f7f6f3_0%,#ffffff_42%,#eef5f0_100%)] px-5 py-8 shadow-sm sm:px-8 sm:py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-800/[0.07] blur-2xl"
      />
      <div className="relative max-w-2xl space-y-6">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-800">
            Course Master Plan
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">
            Hole-by-hole review workspace
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-stone-600">
            Inspect frozen Strategic Plan recommendations against the course —
            starting with Hole 4. This slice reads the reviewed snapshot only;
            nothing is finalized or applied.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center rounded-full border border-emerald-800/15 bg-emerald-800/10 px-3 py-1 text-xs font-semibold text-emerald-900">
            Frozen review — not finalized
          </span>
          <span className="inline-flex items-center rounded-full border border-stone-200 bg-white/80 px-3 py-1 text-xs font-medium text-stone-600">
            {FROZEN_REVIEW_EXPECTED_COUNT} snapshot recommendations
          </span>
          <span className="inline-flex items-center rounded-full border border-stone-200 bg-white/80 px-3 py-1 text-xs font-medium text-stone-600">
            Document {snapshot.document.import_review_stage.replaceAll("_", " ")}
          </span>
        </div>

        <div className="rounded-xl border border-stone-200/90 bg-white/90 p-5 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-500">
                Phase 1 entry
              </p>
              <h2 className="mt-1 text-xl font-semibold text-stone-900">Hole 4</h2>
              <p className="mt-1 text-sm text-stone-600">
                {hole4Count === FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT
                  ? `${FROZEN_REVIEW_HOLE_4_EXPECTED_COUNT} real frozen recommendations`
                  : `${hole4Count} Hole 4 rows`}{" "}
                ready for map-adjacent inspection.
              </p>
            </div>
            <Link
              href="/course/holes/4"
              className="inline-flex items-center rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white no-underline shadow-sm hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
            >
              Open Hole 4
            </Link>
          </div>
        </div>

        <p className="text-sm text-stone-500">
          Other holes are not available in this phase. Advanced editing remains on the{" "}
          <Link
            href="/strategic-plan/documents/import/review"
            className="font-medium text-emerald-900 underline-offset-2 hover:underline"
          >
            Strategic Plan review
          </Link>{" "}
          page.
        </p>
      </div>
    </div>
  );
}
