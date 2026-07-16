import Link from "next/link";
import { cn } from "@/lib/utils";

const links = [
  { href: "/course-plan", label: "Overview" },
  { href: "/course", label: "Course Master Plan" },
  { href: "/strategic-plan", label: "Strategic Plan" },
  { href: "/strategic-plan/documents", label: "Plan Documents" },
  { href: "/trees", label: "Tree Management" },
  { href: "/capital", label: "Capital / Equipment" },
] as const;

function linkActive(currentPath: string, href: (typeof links)[number]["href"]) {
  if (href === "/course") {
    return currentPath === "/course" || currentPath.startsWith("/course/");
  }
  if (href === "/course-plan") {
    return currentPath === "/course-plan";
  }
  if (href === "/strategic-plan") {
    return (
      currentPath.startsWith("/strategic-plan") &&
      !currentPath.startsWith("/strategic-plan/documents")
    );
  }
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

export function CoursePlanNav({ currentPath }: { currentPath: string }) {
  return (
    <nav
      className="mb-6 flex gap-1 overflow-x-auto rounded-xl bg-slate-100/80 p-1"
      aria-label="Course plan"
    >
      {links.map((l) => {
        const active = linkActive(currentPath, l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium no-underline transition-colors",
              active
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
