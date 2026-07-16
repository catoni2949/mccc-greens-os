-- Strategic Plan PDF import foundation (documents + hole-by-hole recommendations)

create table strategic_plan_documents (
  id uuid primary key default uuid_generate_v4(),
  title text not null,
  version_label text,
  document_status text not null default 'draft',
  import_review_stage text not null default 'uploaded',
  source_file_id uuid references files(id) on delete set null,
  source_filename text,
  source_storage_path text,
  source_hash text,
  source_text text,
  source_text_char_count integer,
  plan_year integer,
  prepared_by text,
  superintendent_name text,
  notes text,
  supersedes_document_id uuid references strategic_plan_documents(id) on delete set null,
  active_import_batch_id uuid,
  imported_by uuid references profiles(id) on delete set null,
  imported_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint strategic_plan_documents_document_status_check
    check (
      document_status in (
        'draft',
        'under_review',
        'revised',
        'committee_approved',
        'board_review',
        'member_review',
        'approved',
        'superseded',
        'archived'
      )
    ),
  constraint strategic_plan_documents_import_review_stage_check
    check (
      import_review_stage in (
        'uploaded',
        'text_extracted',
        'structured_extracted',
        'in_review',
        'partially_approved',
        'import_finalized',
        'failed'
      )
    ),
  constraint strategic_plan_documents_source_text_char_count_check
    check (source_text_char_count is null or source_text_char_count >= 0),
  constraint strategic_plan_documents_plan_year_check
    check (plan_year is null or (plan_year >= 1900 and plan_year <= 2200)),
  constraint strategic_plan_documents_no_self_supersede_check
    check (
      supersedes_document_id is null
      or supersedes_document_id is distinct from id
    )
);

create index strategic_plan_documents_status_updated_idx
  on strategic_plan_documents (document_status, updated_at desc);

create index strategic_plan_documents_plan_year_idx
  on strategic_plan_documents (plan_year desc nulls last);

create index strategic_plan_documents_source_hash_idx
  on strategic_plan_documents (source_hash);

create index strategic_plan_documents_supersedes_idx
  on strategic_plan_documents (supersedes_document_id)
  where supersedes_document_id is not null;

create trigger handle_updated_at before update on strategic_plan_documents
  for each row execute procedure moddatetime(updated_at);

comment on table strategic_plan_documents is
  'Uploaded Strategic Plan source documents and import lifecycle (versions, not operational projects)';

create table strategic_plan_recommendations (
  id uuid primary key default uuid_generate_v4(),
  strategic_plan_document_id uuid not null
    references strategic_plan_documents(id) on delete restrict,
  import_batch_id uuid not null,
  hole_number smallint not null,
  area text not null,
  recommendation_text text not null,
  rationale text,
  source_excerpt text,
  source_order integer not null,
  content_hash text not null,
  recommendation_status text not null default 'extracted',
  priority_tier text,
  estimated_cost_low numeric,
  estimated_cost_high numeric,
  implementation_notes text,
  promoted_project_id uuid references strategic_projects(id) on delete set null,
  promoted_at timestamptz,
  reviewed_by uuid references profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint strategic_plan_recommendations_hole_number_check
    check (hole_number >= 1 and hole_number <= 18),
  constraint strategic_plan_recommendations_area_check
    check (
      area in (
        'tee_complex',
        'fairway_complex',
        'green_complex',
        'tree_management',
        'cart_path',
        'rough_area',
        'general'
      )
    ),
  constraint strategic_plan_recommendations_status_check
    check (
      recommendation_status in (
        'extracted',
        'accepted',
        'needs_revision',
        'excluded',
        'approved',
        'deferred',
        'promoted',
        'completed'
      )
    ),
  constraint strategic_plan_recommendations_source_order_check
    check (source_order >= 0),
  constraint strategic_plan_recommendations_recommendation_text_check
    check (length(trim(recommendation_text)) > 0),
  constraint strategic_plan_recommendations_content_hash_check
    check (length(trim(content_hash)) > 0),
  constraint strategic_plan_recommendations_estimated_cost_low_check
    check (estimated_cost_low is null or estimated_cost_low >= 0),
  constraint strategic_plan_recommendations_estimated_cost_high_check
    check (estimated_cost_high is null or estimated_cost_high >= 0),
  constraint strategic_plan_recommendations_cost_range_check
    check (
      estimated_cost_low is null
      or estimated_cost_high is null
      or estimated_cost_low <= estimated_cost_high
    ),
  constraint strategic_plan_recommendations_batch_position_unique
    unique (strategic_plan_document_id, import_batch_id, hole_number, area, source_order),
  constraint strategic_plan_recommendations_batch_content_hash_unique
    unique (strategic_plan_document_id, import_batch_id, content_hash)
);

create index strategic_plan_recommendations_document_hole_area_idx
  on strategic_plan_recommendations (
    strategic_plan_document_id,
    hole_number,
    area,
    source_order
  );

create index strategic_plan_recommendations_document_batch_idx
  on strategic_plan_recommendations (strategic_plan_document_id, import_batch_id);

create index strategic_plan_recommendations_status_idx
  on strategic_plan_recommendations (recommendation_status);

create index strategic_plan_recommendations_promoted_project_idx
  on strategic_plan_recommendations (promoted_project_id)
  where promoted_project_id is not null;

create trigger handle_updated_at before update on strategic_plan_recommendations
  for each row execute procedure moddatetime(updated_at);

comment on table strategic_plan_recommendations is
  'Hole-by-hole Strategic Plan recommendations; promotion links to strategic_projects';

alter table strategic_plan_documents enable row level security;
alter table strategic_plan_recommendations enable row level security;

create policy "authenticated_select_strategic_plan_documents"
  on strategic_plan_documents for select to authenticated using (true);

create policy "authenticated_insert_strategic_plan_documents"
  on strategic_plan_documents for insert to authenticated with check (true);

create policy "authenticated_update_strategic_plan_documents"
  on strategic_plan_documents for update to authenticated using (true) with check (true);

create policy "authenticated_delete_strategic_plan_documents"
  on strategic_plan_documents for delete to authenticated using (true);

create policy "authenticated_select_strategic_plan_recommendations"
  on strategic_plan_recommendations for select to authenticated using (true);

create policy "authenticated_insert_strategic_plan_recommendations"
  on strategic_plan_recommendations for insert to authenticated with check (true);

create policy "authenticated_update_strategic_plan_recommendations"
  on strategic_plan_recommendations for update to authenticated using (true) with check (true);

create policy "authenticated_delete_strategic_plan_recommendations"
  on strategic_plan_recommendations for delete to authenticated using (true);
