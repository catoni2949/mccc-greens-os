-- Doctrine topic shells (body = seed; synthesized_body = AI doctrine). Idempotent by slug.

insert into governance_sections (slug, title, category, doctrine_domain, doctrine_kind, summary, body, sort_order) values
('decision-making-framework', 'Decision-Making Framework', 'standards', 'governance', 'doctrine',
 'What the committee decides vs recommends vs escalates.',
 E'## Framework\nDocument decision rights and escalation paths in Greens OS.', 25),
('chair-agenda-development', 'Agenda Development and Meeting Preparation', 'transition', 'chair', 'doctrine',
 'How the chair prepares agendas and packets.',
 E'## Preparation\nAgenda reflects open actions, board items, superintendent update, and strategic plan status.', 22),
('chair-board-communication', 'Board Communication', 'transition', 'chair', 'doctrine',
 'Board-facing communication standards for the chair.',
 E'## Board communication\nFlag board-relevant items; use board packet generation before presentations.', 23),
('pin-placement-philosophy', 'Pin Placement Philosophy', 'standards', 'course', 'doctrine',
 'Daily pin and setup philosophy.',
 E'## Pins\nDocument setup standards aligned with superintendent and member experience goals.', 85),
('course-setup-philosophy', 'Course Setup Philosophy', 'standards', 'course', 'doctrine',
 'Maintenance setup priorities.',
 E'## Setup\nHeights, rolling, firmness, and daily playability standards.', 86),
('handicap-governance', 'Handicap Governance', 'standards', 'course', 'doctrine',
 'Handicap and course rating governance.',
 E'## Handicap\nAlign with club policies and USGA guidance where applicable.', 87),
('drainage-philosophy', 'Drainage Philosophy', 'standards', 'course', 'doctrine',
 'How drainage projects are selected and prioritized.',
 E'## Drainage\nPrioritize playability, safety, and long-term agronomic health.', 88),
('aerification-philosophy', 'Aerification Philosophy', 'standards', 'course', 'doctrine',
 'Aerification and recovery standards.',
 E'## Aerification\nBalance member disruption with turf health.', 89),
('equipment-replacement-philosophy', 'Equipment Replacement Philosophy', 'procedures', 'operational', 'doctrine',
 'Equipment lifecycle and replacement.',
 E'## Equipment\nEvaluate age, reliability, and capital plan alignment.', 105),
('leasing-philosophy', 'Leasing Philosophy', 'procedures', 'operational', 'doctrine',
 'Lease vs buy considerations.',
 E'## Leasing\nDocument when leasing is preferred for fleet or major equipment.', 106),
('project-prioritization-framework', 'Project Prioritization Framework', 'strategic_continuity', 'operational', 'doctrine',
 'How projects are ranked across the master plan.',
 E'## Prioritization\nUse tier, impact, disruption, and board path.', 107),
('strategic-implementation-matrix', 'Strategic Plan Implementation Matrix', 'strategic_continuity', 'operational', 'doctrine',
 'Implementation sequencing across years.',
 E'## Matrix\nTrack phases, dependencies, and status in Greens OS strategic projects.', 108),
('usga-consultation-process', 'USGA Consultation Process', 'procedures', 'operational', 'doctrine',
 'How USGA input is requested and applied.',
 E'## USGA\nCapture visit findings and tie recommendations to capital and agronomy programs.', 135),
('committee-recruitment', 'Committee Recruitment', 'onboarding', 'continuity', 'doctrine',
 'Recruiting new committee members.',
 E'## Recruitment\nDocument open seats, candidates, and board awareness.', 145),
('historical-continuity-standards', 'Historical Continuity Standards', 'archive', 'continuity', 'doctrine',
 'What must survive leadership change.',
 E'## Continuity\nDoctrine in Greens OS; events remain in meetings and timeline.', 185)
on conflict (slug) do update set
  title = excluded.title,
  category = excluded.category,
  doctrine_domain = excluded.doctrine_domain,
  doctrine_kind = excluded.doctrine_kind,
  summary = excluded.summary,
  sort_order = excluded.sort_order,
  updated_at = now();

update governance_sections set doctrine_domain = 'governance', doctrine_kind = 'doctrine'
where slug in (
  'committee-mission-operating-philosophy',
  'decision-making-framework',
  'strategic-plan-governance',
  'meeting-cadence-agenda-structure',
  'board-liaison-update-process',
  'historical-decisions-rationale',
  'annual-planning-calendar'
) and doctrine_domain is null;

update governance_sections set doctrine_domain = 'chair', doctrine_kind = 'doctrine'
where slug in (
  'chair-role-expectations',
  'superintendent-coordination',
  'chair-agenda-development',
  'chair-board-communication'
) and doctrine_domain is null;

update governance_sections set doctrine_domain = 'course', doctrine_kind = 'doctrine'
where slug in (
  'ted-robinson-design-restoration',
  'tree-management-philosophy',
  'forward-family-tee-philosophy',
  'pin-placement-philosophy',
  'course-setup-philosophy',
  'handicap-governance',
  'bunker-program-sand-strategy',
  'drainage-philosophy',
  'aerification-philosophy',
  'irrigation-water-management'
) and doctrine_domain is null;

update governance_sections set doctrine_domain = 'operational', doctrine_kind = 'doctrine'
where slug in (
  'capital-equipment-planning',
  'equipment-replacement-philosophy',
  'leasing-philosophy',
  'project-prioritization-framework',
  'strategic-implementation-matrix',
  'member-communication-standards',
  'usga-consultation-process'
) and doctrine_domain is null;

update governance_sections set doctrine_domain = 'continuity', doctrine_kind = 'doctrine'
where slug in (
  'committee-member-onboarding',
  'committee-member-offboarding',
  'chair-succession-plan',
  'committee-recruitment',
  'historical-continuity-standards'
) and doctrine_domain is null;
