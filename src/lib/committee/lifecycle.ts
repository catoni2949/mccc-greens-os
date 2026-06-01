import type { CommitteeMember } from "@/lib/database.types";

export const COMMITTEE_LIFECYCLE_STAGES = [
  "candidate",
  "incoming_member",
  "active_member",
  "departing_member",
  "former_member",
] as const;

export type CommitteeLifecycleStage = (typeof COMMITTEE_LIFECYCLE_STAGES)[number];

export const LIFECYCLE_STAGE_LABELS: Record<CommitteeLifecycleStage, string> = {
  candidate: "Candidate",
  incoming_member: "Incoming Member",
  active_member: "Active Member",
  departing_member: "Departing Member",
  former_member: "Former Member",
};

export const LIFECYCLE_CASE_TYPES = [
  "onboarding",
  "offboarding",
  "succession",
] as const;

export type LifecycleCaseType = (typeof LIFECYCLE_CASE_TYPES)[number];

export const LIFECYCLE_CASE_TYPE_LABELS: Record<LifecycleCaseType, string> = {
  onboarding: "Onboarding",
  offboarding: "Offboarding",
  succession: "Succession planning",
};

export const LIFECYCLE_CASE_STATUSES = [
  "planned",
  "in_progress",
  "completed",
] as const;

export type LifecycleCaseStatus = (typeof LIFECYCLE_CASE_STATUSES)[number];

export const LIFECYCLE_CASE_STATUS_LABELS: Record<LifecycleCaseStatus, string> = {
  planned: "Planned",
  in_progress: "In Progress",
  completed: "Completed",
};

export function defaultLifecycleStageForMember(m: CommitteeMember): CommitteeLifecycleStage {
  const stage = m.lifecycle_stage as CommitteeLifecycleStage | null | undefined;
  if (stage && COMMITTEE_LIFECYCLE_STAGES.includes(stage)) return stage;
  if (m.member_type === "former") return "former_member";
  return "active_member";
}

export function displayLifecycleStage(
  stage: string | null | undefined
): string {
  if (!stage) return LIFECYCLE_STAGE_LABELS.active_member;
  const key = stage as CommitteeLifecycleStage;
  return LIFECYCLE_STAGE_LABELS[key] ?? stage;
}

/** Suggested stage when opening a lifecycle case by type. */
export function defaultStageForCaseType(
  caseType: LifecycleCaseType
): CommitteeLifecycleStage {
  switch (caseType) {
    case "onboarding":
      return "incoming_member";
    case "offboarding":
      return "departing_member";
    case "succession":
      return "active_member";
    default:
      return "active_member";
  }
}
