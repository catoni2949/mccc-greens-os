-- Committee lifecycle + operational action archive (institutional vs operations split)

alter table action_items
  add column if not exists archived_at timestamptz;

alter table committee_members
  add column if not exists lifecycle_stage text;

update committee_members
set lifecycle_stage = 'former_member'
where lifecycle_stage is null
  and (member_type = 'former' or lower(trim(status)) in ('inactive', 'alumni'));

update committee_members
set lifecycle_stage = 'active_member'
where lifecycle_stage is null;

alter table committee_members
  alter column lifecycle_stage set default 'active_member';

alter table committee_members
  drop constraint if exists committee_members_lifecycle_stage_check;

alter table committee_members
  add constraint committee_members_lifecycle_stage_check
  check (
    lifecycle_stage in (
      'candidate',
      'incoming_member',
      'active_member',
      'departing_member',
      'former_member'
    )
  );

create table if not exists committee_lifecycle_cases (
  id uuid primary key default uuid_generate_v4(),
  case_type text not null,
  lifecycle_stage text not null,
  case_status text not null default 'planned',
  committee_member_id uuid references committee_members(id) on delete set null,
  subject_name text not null,
  chair_transition_id uuid references chair_transitions(id) on delete set null,
  effective_date date,
  summary text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint committee_lifecycle_cases_case_type_check
    check (case_type in ('onboarding', 'offboarding', 'succession')),
  constraint committee_lifecycle_cases_lifecycle_stage_check
    check (
      lifecycle_stage in (
        'candidate',
        'incoming_member',
        'active_member',
        'departing_member',
        'former_member'
      )
    ),
  constraint committee_lifecycle_cases_case_status_check
    check (case_status in ('planned', 'in_progress', 'completed'))
);

create index if not exists committee_lifecycle_cases_type_idx
  on committee_lifecycle_cases (case_type, case_status);

create trigger handle_updated_at before update on committee_lifecycle_cases
  for each row execute procedure moddatetime(updated_at);

comment on table committee_lifecycle_cases is
  'First-class onboarding, offboarding, and succession cases (committee operations)';

alter table committee_lifecycle_cases enable row level security;

create policy "authenticated_select_committee_lifecycle_cases"
  on committee_lifecycle_cases for select to authenticated using (true);

create policy "authenticated_insert_committee_lifecycle_cases"
  on committee_lifecycle_cases for insert to authenticated with check (true);

create policy "authenticated_update_committee_lifecycle_cases"
  on committee_lifecycle_cases for update to authenticated using (true) with check (true);

create policy "authenticated_delete_committee_lifecycle_cases"
  on committee_lifecycle_cases for delete to authenticated using (true);
