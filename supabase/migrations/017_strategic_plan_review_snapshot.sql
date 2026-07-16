-- Immutable frozen Strategic Plan review snapshot (pre-finalization).
-- Separate from strategic_plan_recommendations. No apply/finalize semantics.

create table strategic_plan_review_batches (
  import_batch_id uuid primary key,
  strategic_plan_document_id uuid not null
    references strategic_plan_documents(id) on delete restrict,
  source_artifact_sha256 text not null,
  canonical_snapshot_sha256 text not null,
  recommendation_count integer not null,
  materialized_by uuid not null
    references profiles(id) on delete restrict,
  materialized_at timestamptz not null default now(),
  constraint strategic_plan_review_batches_source_artifact_sha256_check
    check (source_artifact_sha256 ~ '^[0-9a-f]{64}$'),
  constraint strategic_plan_review_batches_canonical_snapshot_sha256_check
    check (canonical_snapshot_sha256 ~ '^[0-9a-f]{64}$'),
  constraint strategic_plan_review_batches_recommendation_count_check
    check (recommendation_count > 0)
);

create table strategic_plan_review_recommendations (
  id uuid primary key default uuid_generate_v4(),
  review_batch_id uuid not null
    references strategic_plan_review_batches(import_batch_id) on delete restrict,
  client_key text not null,
  review_order integer not null,
  hole_number smallint not null,
  area text not null,
  recommendation_text text not null,
  rationale text,
  source_excerpt text,
  included boolean not null,
  grounding text not null,
  validation_flags text[] not null default '{}',
  content_hash text not null,
  constraint strategic_plan_review_recommendations_client_key_check
    check (length(trim(client_key)) > 0),
  constraint strategic_plan_review_recommendations_review_order_check
    check (review_order >= 0),
  constraint strategic_plan_review_recommendations_hole_number_check
    check (hole_number >= 1 and hole_number <= 18),
  constraint strategic_plan_review_recommendations_area_check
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
  constraint strategic_plan_review_recommendations_text_check
    check (length(trim(recommendation_text)) > 0),
  constraint strategic_plan_review_recommendations_content_hash_check
    check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint strategic_plan_review_recommendations_grounding_check
    check (grounding in ('verified', 'questionable')),
  constraint strategic_plan_review_recommendations_validation_flags_no_null
    check (array_position(validation_flags, null) is null),
  constraint strategic_plan_review_recommendations_batch_order_unique
    unique (review_batch_id, review_order),
  constraint strategic_plan_review_recommendations_batch_hash_unique
    unique (review_batch_id, content_hash),
  constraint strategic_plan_review_recommendations_batch_client_key_unique
    unique (review_batch_id, client_key)
);

create index strategic_plan_review_recommendations_batch_hole_order_idx
  on strategic_plan_review_recommendations (
    review_batch_id,
    hole_number,
    review_order
  );

comment on table strategic_plan_review_batches is
  'Immutable pre-finalization Strategic Plan review snapshots; not finalized recommendations';

comment on table strategic_plan_review_recommendations is
  'Immutable review rows for a frozen import batch; separate from strategic_plan_recommendations';

alter table strategic_plan_review_batches enable row level security;
alter table strategic_plan_review_recommendations enable row level security;

revoke all on table strategic_plan_review_batches from anon;
revoke all on table strategic_plan_review_recommendations from anon;

revoke all on table strategic_plan_review_batches from public;
revoke all on table strategic_plan_review_recommendations from public;

revoke insert, update, delete, truncate, references, trigger
  on table strategic_plan_review_batches from authenticated;
revoke insert, update, delete, truncate, references, trigger
  on table strategic_plan_review_recommendations from authenticated;

grant select on table strategic_plan_review_batches to authenticated;
grant select on table strategic_plan_review_recommendations to authenticated;

create policy "authenticated_select_strategic_plan_review_batches"
  on strategic_plan_review_batches
  for select
  to authenticated
  using (true);

create policy "authenticated_select_strategic_plan_review_recommendations"
  on strategic_plan_review_recommendations
  for select
  to authenticated
  using (true);
