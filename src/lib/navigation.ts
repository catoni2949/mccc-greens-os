import {
  Home,
  CalendarDays,
  Map,
  Users,
  BookOpen,
  type LucideIcon,
} from "lucide-react";

export const PRIMARY_NAV: {
  href: string;
  label: string;
  icon: LucideIcon;
  matchPrefixes: readonly string[];
}[] = [
  {
    href: "/dashboard",
    label: "Home",
    icon: Home,
    matchPrefixes: ["/dashboard", "/chair", "/actions", "/search"],
  },
  {
    href: "/meetings",
    label: "Meetings",
    icon: CalendarDays,
    matchPrefixes: ["/meetings"],
  },
  {
    href: "/course-plan",
    label: "Course Plan",
    icon: Map,
    matchPrefixes: ["/course-plan", "/course", "/strategic-plan", "/trees", "/capital"],
  },
  {
    href: "/committee/operations",
    label: "Committee",
    icon: Users,
    matchPrefixes: ["/committee"],
  },
  {
    href: "/governance",
    label: "Knowledge Base",
    icon: BookOpen,
    matchPrefixes: ["/governance", "/knowledge-base", "/timeline", "/admin"],
  },
];

export function navItemActive(pathname: string, matchPrefixes: readonly string[]) {
  return matchPrefixes.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}
