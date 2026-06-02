/**
 * Institutional doctrine topics — synthesized from the full historical corpus.
 * Meetings are events; doctrine is accumulated wisdom.
 */

export const DOCTRINE_DOMAINS = [
  "course",
  "governance",
  "chair",
  "operational",
  "continuity",
] as const;

export type DoctrineDomain = (typeof DOCTRINE_DOMAINS)[number];

export const DOCTRINE_DOMAIN_LABELS: Record<DoctrineDomain, string> = {
  course: "Course doctrine",
  governance: "Governance doctrine",
  chair: "Chair doctrine",
  operational: "Operational doctrine",
  continuity: "Committee continuity doctrine",
};

export type DoctrineTopic = {
  slug: string;
  title: string;
  doctrine_domain: DoctrineDomain;
  /** Extra keywords for corpus matching (beyond slug tokens). */
  keywords?: string[];
};

export const INSTITUTIONAL_DOCTRINE_TOPICS: DoctrineTopic[] = [
  {
    slug: "committee-mission-operating-philosophy",
    title: "Committee Mission and Operating Philosophy",
    doctrine_domain: "governance",
    keywords: ["charter", "advisory", "scope", "philosophy"],
  },
  {
    slug: "decision-making-framework",
    title: "Decision-Making Framework",
    doctrine_domain: "governance",
    keywords: ["decide", "recommend", "escalat", "authority", "approval"],
  },
  {
    slug: "strategic-plan-governance",
    title: "Strategic Plan Governance",
    doctrine_domain: "governance",
    keywords: ["master plan", "board approval", "town hall", "tier", "implementation"],
  },
  {
    slug: "meeting-cadence-agenda-structure",
    title: "Meeting Governance",
    doctrine_domain: "governance",
    keywords: ["agenda", "minutes", "cadence", "meeting structure"],
  },
  {
    slug: "board-liaison-update-process",
    title: "Board Liaison Process",
    doctrine_domain: "governance",
    keywords: ["board update", "liaison", "stacey", "five minute"],
  },
  {
    slug: "chair-role-expectations",
    title: "Chair Role and Expectations",
    doctrine_domain: "chair",
    keywords: ["chair responsibilities", "leadership", "expectations"],
  },
  {
    slug: "superintendent-coordination",
    title: "Superintendent / Chair Working Relationship",
    doctrine_domain: "chair",
    keywords: ["superintendent", "dwayne", "agronomy", "coordination"],
  },
  {
    slug: "chair-agenda-development",
    title: "Agenda Development and Meeting Preparation",
    doctrine_domain: "chair",
    keywords: ["agenda", "prep", "packet", "follow-up"],
  },
  {
    slug: "chair-board-communication",
    title: "Board Communication",
    doctrine_domain: "chair",
    keywords: ["board prep", "presentation", "board packet"],
  },
  {
    slug: "tree-management-philosophy",
    title: "Tree Management Philosophy",
    doctrine_domain: "course",
    keywords: ["tree", "removal", "corridor", "shade", "airflow", "replant"],
  },
  {
    slug: "ted-robinson-design-restoration",
    title: "Ted Robinson Restoration Philosophy",
    doctrine_domain: "course",
    keywords: ["robinson", "design intent", "restoration", "shot value"],
  },
  {
    slug: "forward-family-tee-philosophy",
    title: "Family Tee Philosophy",
    doctrine_domain: "course",
    keywords: ["forward tee", "family tee", "juniors", "pace of play"],
  },
  {
    slug: "pin-placement-philosophy",
    title: "Pin Placement Philosophy",
    doctrine_domain: "course",
    keywords: ["pin", "hole location", "setup", "daily setup"],
  },
  {
    slug: "course-setup-philosophy",
    title: "Course Setup Philosophy",
    doctrine_domain: "course",
    keywords: ["setup", "mowing", "heights", "rolling", "firmness"],
  },
  {
    slug: "handicap-governance",
    title: "Handicap Governance",
    doctrine_domain: "course",
    keywords: ["handicap", "slope", "rating", "ghin"],
  },
  {
    slug: "bunker-program-sand-strategy",
    title: "Bunker Philosophy",
    doctrine_domain: "course",
    keywords: ["bunker", "sand", "bunker sand"],
  },
  {
    slug: "drainage-philosophy",
    title: "Drainage Philosophy",
    doctrine_domain: "course",
    keywords: ["drainage", "wet", "standing water", "tile"],
  },
  {
    slug: "aerification-philosophy",
    title: "Aerification Philosophy",
    doctrine_domain: "course",
    keywords: ["aerification", "aerify", "vent", "topdress"],
  },
  {
    slug: "irrigation-water-management",
    title: "Irrigation and Water Management",
    doctrine_domain: "course",
    keywords: ["irrigation", "water", "pump", "heads"],
  },
  {
    slug: "capital-equipment-planning",
    title: "Capital Planning Process",
    doctrine_domain: "operational",
    keywords: ["capital", "budget", "cip", "approval"],
  },
  {
    slug: "equipment-replacement-philosophy",
    title: "Equipment Replacement Philosophy",
    doctrine_domain: "operational",
    keywords: ["mower", "equipment", "replacement", "lease", "fleet"],
  },
  {
    slug: "leasing-philosophy",
    title: "Leasing Philosophy",
    doctrine_domain: "operational",
    keywords: ["lease", "rental", "financing"],
  },
  {
    slug: "project-prioritization-framework",
    title: "Project Prioritization Framework",
    doctrine_domain: "operational",
    keywords: ["priorit", "sequence", "tier", "rank"],
  },
  {
    slug: "strategic-implementation-matrix",
    title: "Strategic Plan Implementation Matrix",
    doctrine_domain: "operational",
    keywords: ["implementation", "matrix", "phase", "milestone"],
  },
  {
    slug: "member-communication-standards",
    title: "Member Communication Strategy",
    doctrine_domain: "operational",
    keywords: ["newsletter", "communication", "member education", "town hall"],
  },
  {
    slug: "usga-consultation-process",
    title: "USGA Consultation Process",
    doctrine_domain: "operational",
    keywords: ["usga", "consult", "visit", "recommendation"],
  },
  {
    slug: "committee-recruitment",
    title: "Committee Recruitment",
    doctrine_domain: "continuity",
    keywords: ["recruit", "vacancy", "candidate", "open seat"],
  },
  {
    slug: "committee-member-onboarding",
    title: "Committee Onboarding",
    doctrine_domain: "continuity",
    keywords: ["onboard", "incoming member", "new member"],
  },
  {
    slug: "committee-member-offboarding",
    title: "Committee Offboarding",
    doctrine_domain: "continuity",
    keywords: ["offboard", "depart", "handoff", "step down"],
  },
  {
    slug: "chair-succession-plan",
    title: "Succession Planning",
    doctrine_domain: "continuity",
    keywords: ["succession", "transition", "incoming chair", "outgoing"],
  },
  {
    slug: "historical-continuity-standards",
    title: "Historical Continuity Standards",
    doctrine_domain: "continuity",
    keywords: ["continuity", "archive", "timeline", "institutional memory"],
  },
  {
    slug: "historical-decisions-rationale",
    title: "Historical Decisions and Rationale",
    doctrine_domain: "governance",
    keywords: ["decision", "rationale", "precedent"],
  },
  {
    slug: "annual-planning-calendar",
    title: "Annual Planning Calendar",
    doctrine_domain: "governance",
    keywords: ["annual", "calendar", "rhythm", "fall board"],
  },
];

export const DOCTRINE_TOPIC_SLUGS = INSTITUTIONAL_DOCTRINE_TOPICS.map((t) => t.slug);

/** Legacy Bible list — kept in sync for targeted synthesis. */
export const BIBLE_FRAMEWORK_SECTIONS = INSTITUTIONAL_DOCTRINE_TOPICS.map((t) => ({
  slug: t.slug,
  title: t.title,
}));

export const BIBLE_SECTION_SLUGS = DOCTRINE_TOPIC_SLUGS;

export function doctrineTopicBySlug(slug: string): DoctrineTopic | undefined {
  return INSTITUTIONAL_DOCTRINE_TOPICS.find((t) => t.slug === slug);
}

export function keywordsForDoctrineSlug(slug: string): string[] {
  const topic = doctrineTopicBySlug(slug);
  const fromSlug = slug.split("-").filter((w) => w.length > 3);
  return [...fromSlug, ...(topic?.keywords ?? [])];
}
