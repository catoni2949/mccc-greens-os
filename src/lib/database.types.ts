export type Meeting = {
  id: string;
  title: string;
  meeting_type: string;
  meeting_date: string | null;
  start_time: string | null;
  status: string;
  attendees: string | null;
  agenda: string | null;
  raw_transcript: string | null;
  summary: string | null;
  decisions: string | null;
  notes: string | null;
  next_meeting_date: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ActionItem = {
  id: string;
  title: string;
  owner: string | null;
  status: string;
  priority: string;
  category: string | null;
  due_date: string | null;
  hole_or_area: string | null;
  source_meeting_id: string | null;
  linked_project_id: string | null;
  board_relevance: boolean;
  notes: string | null;
  source_excerpt: string | null;
  completed_at: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StrategicProject = {
  id: string;
  title: string;
  hole_or_area: string | null;
  category: string | null;
  status: string;
  priority_tier: string | null;
  strategic_rationale: string | null;
  estimated_cost_class: string | null;
  labor_type: string | null;
  disruption_level: string | null;
  member_visibility: string | null;
  board_status: string | null;
  membership_status: string | null;
  dependencies: string | null;
  source_meeting_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type StrategicPlanDocument = {
  id: string;
  title: string;
  version_label: string | null;
  document_status: string;
  import_review_stage: string;
  source_file_id: string | null;
  source_filename: string | null;
  source_storage_path: string | null;
  source_hash: string | null;
  source_text: string | null;
  source_text_char_count: number | null;
  plan_year: number | null;
  prepared_by: string | null;
  superintendent_name: string | null;
  notes: string | null;
  supersedes_document_id: string | null;
  active_import_batch_id: string | null;
  imported_by: string | null;
  imported_at: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StrategicPlanRecommendation = {
  id: string;
  strategic_plan_document_id: string;
  import_batch_id: string;
  hole_number: number;
  area: string;
  recommendation_text: string;
  rationale: string | null;
  source_excerpt: string | null;
  source_order: number;
  content_hash: string;
  recommendation_status: string;
  priority_tier: string | null;
  estimated_cost_low: number | null;
  estimated_cost_high: number | null;
  implementation_notes: string | null;
  promoted_project_id: string | null;
  promoted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StrategicPlanReviewBatch = {
  import_batch_id: string;
  strategic_plan_document_id: string;
  source_artifact_sha256: string;
  canonical_snapshot_sha256: string;
  recommendation_count: number;
  materialized_by: string;
  materialized_at: string;
};

export type StrategicPlanReviewRecommendation = {
  id: string;
  review_batch_id: string;
  client_key: string;
  review_order: number;
  hole_number: number;
  area: string;
  recommendation_text: string;
  rationale: string | null;
  source_excerpt: string | null;
  included: boolean;
  grounding: string;
  validation_flags: string[];
  content_hash: string;
};

export type FileRecord = {
  id: string;
  file_name: string;
  file_url: string;
  file_type: string | null;
  bucket_path: string | null;
  linked_type: string;
  linked_id: string | null;
  notes: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
};

export type MeetingWithActionCount = Meeting & {
  action_items?: { count: number }[];
};

export type TreeItem = {
  id: string;
  title: string;
  hole_or_area: string | null;
  tree_type: string | null;
  issue: string | null;
  rationale: string | null;
  turf_impact: string | null;
  tree_health_impact: string | null;
  safety_impact: string | null;
  shot_value_impact: string | null;
  permit_status: string;
  committee_status: string;
  board_status: string;
  target_season: string | null;
  linked_project_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CapitalItem = {
  id: string;
  title: string;
  item_type: string | null;
  estimated_cost: number | null;
  target_year: number | null;
  target_season: string | null;
  priority: string;
  status: string;
  owner: string | null;
  funding_notes: string | null;
  board_status: string | null;
  linked_project_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type CommitteeMember = {
  id: string;
  full_name: string;
  role: string | null;
  member_type: string;
  lifecycle_stage: string | null;
  status: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
};

export type CommitteeLifecycleCase = {
  id: string;
  case_type: string;
  lifecycle_stage: string;
  case_status: string;
  committee_member_id: string | null;
  subject_name: string;
  chair_transition_id: string | null;
  effective_date: string | null;
  summary: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type MemberFeedback = {
  id: string;
  topic: string;
  category: string | null;
  feedback_text: string | null;
  source: string | null;
  status: string;
  owner: string | null;
  linked_project_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};
