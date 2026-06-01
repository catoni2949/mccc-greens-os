import type { CommitteeMember } from "@/lib/database.types";

export const COMMITTEE_MEMBER_TYPES = [
  "committee",
  "staff",
  "board_liaison",
  "advisor",
  "former",
] as const;

export type CommitteeMemberType = (typeof COMMITTEE_MEMBER_TYPES)[number];

export const ROSTER_SECTIONS: {
  memberType: CommitteeMemberType;
  label: string;
}[] = [
  { memberType: "committee", label: "Committee Members" },
  { memberType: "board_liaison", label: "Board Liaison" },
  { memberType: "staff", label: "Staff" },
  { memberType: "advisor", label: "Advisors" },
  { memberType: "former", label: "Former Members" },
];

export function normalizeMemberStatus(status: string | null | undefined): string {
  const s = (status ?? "active").trim().toLowerCase();
  if (s === "inactive" || s === "alumni") return "inactive";
  if (s === "active") return "active";
  return s;
}

export function displayMemberStatus(status: string | null | undefined): string {
  const n = normalizeMemberStatus(status);
  return n.charAt(0).toUpperCase() + n.slice(1);
}

function memberType(m: CommitteeMember): string {
  return m.member_type ?? "committee";
}

export function isFormerMember(m: CommitteeMember): boolean {
  return memberType(m) === "former";
}

export function isActiveRosterMember(m: CommitteeMember): boolean {
  return normalizeMemberStatus(m.status) === "active" && memberType(m) !== "former";
}

export function groupMembersForDisplay(
  members: CommitteeMember[],
  options: { showFormer: boolean; search: string }
): { sectionLabel: string; members: CommitteeMember[] }[] {
  const q = options.search.trim().toLowerCase();
  const matchesSearch = (m: CommitteeMember) =>
    !q ||
    m.full_name.toLowerCase().includes(q) ||
    (m.role ?? "").toLowerCase().includes(q);

  const visible = members.filter((m) => {
    if (!matchesSearch(m)) return false;
    if (memberType(m) === "former") return options.showFormer;
    if (normalizeMemberStatus(m.status) === "inactive") return options.showFormer;
    return normalizeMemberStatus(m.status) === "active";
  });

  const sections: { sectionLabel: string; members: CommitteeMember[] }[] = [];

  for (const { memberType: sectionType, label } of ROSTER_SECTIONS) {
    if (sectionType === "former" && !options.showFormer) continue;
    const inSection = visible
      .filter((m) => memberType(m) === sectionType)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
    if (inSection.length) sections.push({ sectionLabel: label, members: inSection });
  }

  const known = new Set(ROSTER_SECTIONS.map((s) => s.memberType));
  const other = visible.filter(
    (m) => !known.has(memberType(m) as CommitteeMemberType)
  );
  if (other.length) {
    sections.push({
      sectionLabel: "Other",
      members: other.sort((a, b) => a.full_name.localeCompare(b.full_name)),
    });
  }

  return sections;
}
