-- Institutional doctrine layer (synthesized wisdom distinct from meeting events)

alter table governance_sections
  add column if not exists doctrine_domain text;

alter table governance_sections
  add column if not exists doctrine_kind text not null default 'doctrine';

alter table governance_sections
  drop constraint if exists governance_sections_doctrine_kind_check;

alter table governance_sections
  add constraint governance_sections_doctrine_kind_check
  check (doctrine_kind in ('doctrine', 'framework_seed'));

alter table governance_sections
  drop constraint if exists governance_sections_doctrine_domain_check;

alter table governance_sections
  add constraint governance_sections_doctrine_domain_check
  check (
    doctrine_domain is null
    or doctrine_domain in (
      'course',
      'governance',
      'chair',
      'operational',
      'continuity'
    )
  );

create table if not exists doctrine_synthesis_runs (
  id uuid primary key default uuid_generate_v4(),
  status text not null default 'running',
  scope text not null default 'full_rebuild',
  corpus_stats jsonb,
  sections_updated integer not null default 0,
  decisions_updated integer not null default 0,
  artifacts_updated text[] not null default '{}',
  errors jsonb not null default '[]'::jsonb,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint doctrine_synthesis_runs_status_check
    check (status in ('running', 'completed', 'failed'))
);

create index if not exists doctrine_synthesis_runs_started_idx
  on doctrine_synthesis_runs (started_at desc);

alter table doctrine_synthesis_runs enable row level security;

create policy "authenticated_select_doctrine_synthesis_runs"
  on doctrine_synthesis_runs for select to authenticated using (true);

create policy "authenticated_insert_doctrine_synthesis_runs"
  on doctrine_synthesis_runs for insert to authenticated with check (true);

create policy "authenticated_update_doctrine_synthesis_runs"
  on doctrine_synthesis_runs for update to authenticated using (true) with check (true);

comment on column governance_sections.doctrine_domain is
  'Course | governance | chair | operational | continuity — institutional doctrine grouping';

comment on table doctrine_synthesis_runs is
  'Audit log for full-corpus doctrine rebuild (idempotent, repeatable)';
