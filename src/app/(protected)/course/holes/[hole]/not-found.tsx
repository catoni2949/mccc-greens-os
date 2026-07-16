import Link from "next/link";

export default function CourseHoleNotFound() {
  return (
    <div className="rounded-2xl border border-stone-200 bg-stone-50 px-6 py-10 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-500">
        Course Master Plan
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-stone-900">
        Hole not available yet
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
        Phase 1 includes Hole 4 only. Other holes will open after this vertical
        slice is validated.
      </p>
      <Link
        href="/course"
        className="mt-6 inline-flex rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white no-underline hover:bg-emerald-900"
      >
        Back to Course Master Plan
      </Link>
    </div>
  );
}
