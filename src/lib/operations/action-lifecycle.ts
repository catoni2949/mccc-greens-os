import { ACTION_OPERATIONAL_STATUSES } from "@/lib/constants";

/** Terminal states — searchable, excluded from operational dashboards. */
export function isArchivedStatus(status: string | null | undefined): boolean {
  return (status ?? "").trim().toLowerCase() === "archived";
}

export function isCompletedStatus(status: string | null | undefined): boolean {
  return (status ?? "").trim().toLowerCase() === "completed";
}

/** Completed or archived — not on open operational views. */
export function isClosedOperationalStatus(
  status: string | null | undefined
): boolean {
  return isCompletedStatus(status) || isArchivedStatus(status);
}

/** Active pipeline: Open → In Progress → Waiting (+ legacy Deferred). */
export function isOperationalActionStatus(
  status: string | null | undefined
): boolean {
  const s = (status ?? "").trim().toLowerCase();
  if (isClosedOperationalStatus(status)) return false;
  return (ACTION_OPERATIONAL_STATUSES as readonly string[]).some(
    (x) => x.toLowerCase() === s
  );
}

export function actionCountsAsOperationalDashboard(item: {
  status: string;
}): boolean {
  return !isClosedOperationalStatus(item.status);
}
