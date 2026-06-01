import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { isArchivedStatus, isCompletedStatus } from "@/lib/operations/action-lifecycle";
import type { VariantProps } from "class-variance-authority";

type BadgeVariant = NonNullable<
  VariantProps<typeof import("@/components/ui/badge").badgeVariants>["variant"]
>;

export function statusBadgeVariant(
  status: string,
  priority?: string
): BadgeVariant {
  if (priority === "High" && !isCompletedStatus(status) && !isArchivedStatus(status))
    return "destructive";
  if (status === "Completed" || status === "Archived") return "secondary";
  if (status === "In Progress") return "outline";
  if (status === "High" || status === "High Priority") return "destructive";
  return "default";
}

export function StatusBadge({
  status,
  priority,
  className,
}: {
  status: string;
  priority?: string;
  className?: string;
}) {
  const variant = statusBadgeVariant(status, priority);
  return (
    <Badge
      variant={variant}
      className={
        isCompletedStatus(status)
          ? cn(
              "border-emerald-200 bg-emerald-50 text-emerald-800",
              className
            )
          : isArchivedStatus(status)
            ? cn("border-slate-200 bg-slate-100 text-slate-600", className)
            : className
      }
    >
      {status}
    </Badge>
  );
}

export function PriorityBadge({
  priority,
  className,
}: {
  priority: string;
  className?: string;
}) {
  const variant =
    priority === "High" ? "destructive" : priority === "Low" ? "ghost" : "default";
  return (
    <Badge variant={variant} className={className}>
      {priority}
    </Badge>
  );
}
