import { ExecutiveSummaryCard } from "@/components/executive-summary-card";
import { CoursePlanNav } from "@/components/course-plan-nav";

const sections = [
  {
    href: "/strategic-plan",
    title: "Strategic Plan",
    description: "Master plan initiatives and sequencing.",
  },
  {
    href: "/trees",
    title: "Tree Management",
    description: "Committee tree program and board path.",
  },
  {
    href: "/capital",
    title: "Capital / Equipment",
    description: "Funding and equipment priorities.",
  },
  {
    href: "/strategic-plan",
    title: "Projects",
    description: "Active strategic and course projects.",
  },
] as const;

export default function CoursePlanPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <header className="mb-6 px-1">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          Course Plan
        </h1>
        <p className="mt-1 text-base text-slate-500">
          Only imported transcript data and approved records appear here.
        </p>
      </header>
      <CoursePlanNav currentPath="/course-plan" />
      <div className="space-y-4">
        {sections.map((s) => (
          <ExecutiveSummaryCard
            key={s.title}
            title={s.title}
            subtitle={s.description}
            href={s.href}
          >
            <span className="text-sm font-medium text-green-700">Open →</span>
          </ExecutiveSummaryCard>
        ))}
      </div>
    </div>
  );
}
