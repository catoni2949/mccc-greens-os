/**
 * Greens OS separates institutional memory from day-to-day committee operations.
 */

export const INSTITUTIONAL_MEMORY_DOMAINS = [
  "Institutional doctrine (course, governance, chair, operations, continuity)",
  "Philosophy & operating doctrine (Committee Bible)",
  "Governance standards and procedures",
  "Historical decisions and rationale",
  "Strategic plan evolution",
  "Committee history and timeline",
] as const;

export const COMMITTEE_OPERATIONS_DOMAINS = [
  "Active initiatives and action items",
  "Board approvals and liaison follow-up",
  "Staff coordination and superintendent sync",
  "Member recruitment and lifecycle",
  "Onboarding, offboarding, and chair succession",
] as const;
