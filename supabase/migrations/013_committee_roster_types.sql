-- Committee roster: member_type + normalized status (active / inactive)

alter table committee_members
  add column if not exists member_type text not null default 'committee';

update committee_members
set status = lower(trim(status))
where status is not null;

update committee_members
set status = case
  when lower(trim(status)) in ('inactive', 'alumni') then 'inactive'
  else 'active'
end;

alter table committee_members
  alter column status set default 'active';

alter table committee_members
  drop constraint if exists committee_members_member_type_check;

alter table committee_members
  add constraint committee_members_member_type_check
  check (
    member_type in (
      'committee',
      'staff',
      'board_liaison',
      'advisor',
      'former'
    )
  );

alter table committee_members
  drop constraint if exists committee_members_status_check;

alter table committee_members
  add constraint committee_members_status_check
  check (status in ('active', 'inactive'));

comment on column committee_members.member_type is 'committee | staff | board_liaison | advisor | former';
