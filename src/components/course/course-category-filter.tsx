"use client";

import { cn } from "@/lib/utils";
import type { CourseAreaFilter } from "@/lib/course/hole-workspace-state";
import type { StrategicPlanArea } from "@/lib/import/strategic-plan/strategic-plan-import-schema";

export function CourseCategoryFilter({
  totalCount,
  areas,
  value,
  onChange,
  compact = false,
}: {
  totalCount: number;
  areas: Array<{ area: StrategicPlanArea; label: string; count: number }>;
  value: CourseAreaFilter;
  onChange: (next: CourseAreaFilter) => void;
  compact?: boolean;
}) {
  const options: Array<{ id: CourseAreaFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: totalCount },
    ...areas.map((item) => ({
      id: item.area,
      label: item.label,
      count: item.count,
    })),
  ];

  return (
    <div
      className={cn(
        "flex flex-wrap gap-1.5",
        compact ? "gap-1" : "gap-1.5"
      )}
      role="toolbar"
      aria-label="Filter by category"
    >
      {options.map((option) => {
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            aria-pressed={active}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40",
              compact && "px-2 py-0.5 text-[11px]",
              active
                ? "border-emerald-800/20 bg-emerald-800 text-white"
                : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            )}
          >
            {option.label}
            <span className={cn("ml-1 tabular-nums", active ? "text-emerald-100" : "text-stone-400")}>
              {option.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
