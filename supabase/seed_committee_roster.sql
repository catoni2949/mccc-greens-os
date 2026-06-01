-- MCCC Greens OS — core committee roster (no demo meetings/projects/trees)
-- Idempotent: skips if any member already exists.

insert into committee_members (full_name, role, status, start_date)
select v.full_name, v.role, v.status, v.start_date
from (
  values
    ('Ryan Caton', 'Greens Committee Chair', 'Active', '2026-05-01'::date),
    ('Dwayne', 'Superintendent', 'Active', null::date),
    ('Stacey', 'Board Liaison', 'Active', null::date),
    ('Mike Zehr', 'Secretary / Minutes', 'Active', null::date)
) as v(full_name, role, status, start_date)
where not exists (select 1 from committee_members limit 1);
