-- Mill Creek Country Club — real Greens Committee roster (idempotent)
-- Inserts missing members; updates role/member_type/status for known names only.

delete from committee_members
where full_name in (
  'Dwayne Carter',
  'Mike Sullivan',
  'Ryan Mitchell',
  'Stacey Nguyen'
);

delete from committee_members
where full_name in ('Dwayne', 'Stacey');

insert into committee_members (full_name, role, member_type, status, start_date, notes)
select v.full_name, v.role, v.member_type, v.status, v.start_date, v.notes
from (
  values
    ('Ryan Caton', 'Chair', 'committee', 'active', '2026-05-01'::date, null::text),
    ('Chris Hayes', 'Committee Member', 'committee', 'active', null::date, null::text),
    ('Kelly Denessen', 'Committee Member', 'committee', 'active', null::date, null::text),
    ('Lindsay Stave', 'Committee Member', 'committee', 'active', null::date, null::text),
    ('Ally', 'Committee Member', 'committee', 'active', null::date, 'Last name unknown'),
    ('Stacey Van de Mark', 'Board Liaison', 'board_liaison', 'active', null::date, null::text),
    ('Dwayne Scott', 'Superintendent', 'staff', 'active', null::date, null::text),
    ('Mike Zehr', 'Secretary / Minutes', 'staff', 'active', null::date, null::text),
    ('Mike Slobojan', 'General Manager', 'staff', 'active', null::date, null::text),
    ('Lucinda Hiner', 'Former Committee Member', 'former', 'inactive', null::date, null::text),
    ('Marc Medley', 'Former Chair', 'former', 'inactive', null::date, null::text),
    ('Alex Mroz', 'Former Committee Member / Strategic Planning', 'former', 'inactive', null::date, null::text),
    ('Paul Bonorden', 'Former Committee Member', 'former', 'inactive', null::date, null::text)
) as v(full_name, role, member_type, status, start_date, notes)
where not exists (
  select 1 from committee_members m
  where lower(trim(m.full_name)) = lower(trim(v.full_name))
);

update committee_members m
set
  role = v.role,
  member_type = v.member_type,
  status = v.status,
  start_date = coalesce(v.start_date, m.start_date),
  notes = coalesce(v.notes, m.notes)
from (
  values
    ('Ryan Caton', 'Chair', 'committee', 'active', '2026-05-01'::date, null::text),
    ('Chris Hayes', 'Committee Member', 'committee', 'active', null::date, null::text),
    ('Kelly Denessen', 'Committee Member', 'committee', 'active', null::date, null::text),
    ('Lindsay Stave', 'Committee Member', 'committee', 'active', null::date, null::text),
    ('Ally', 'Committee Member', 'committee', 'active', null::date, 'Last name unknown'),
    ('Stacey Van de Mark', 'Board Liaison', 'board_liaison', 'active', null::date, null::text),
    ('Dwayne Scott', 'Superintendent', 'staff', 'active', null::date, null::text),
    ('Mike Zehr', 'Secretary / Minutes', 'staff', 'active', null::date, null::text),
    ('Mike Slobojan', 'General Manager', 'staff', 'active', null::date, null::text),
    ('Lucinda Hiner', 'Former Committee Member', 'former', 'inactive', null::date, null::text),
    ('Marc Medley', 'Former Chair', 'former', 'inactive', null::date, null::text),
    ('Alex Mroz', 'Former Committee Member / Strategic Planning', 'former', 'inactive', null::date, null::text),
    ('Paul Bonorden', 'Former Committee Member', 'former', 'inactive', null::date, null::text)
) as v(full_name, role, member_type, status, start_date, notes)
where lower(trim(m.full_name)) = lower(trim(v.full_name));

update committee_members
set lifecycle_stage = 'former_member'
where member_type = 'former' and (lifecycle_stage is null or lifecycle_stage = 'active_member');

update committee_members
set lifecycle_stage = 'active_member'
where member_type <> 'former' and lifecycle_stage is null;
