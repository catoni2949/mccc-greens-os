-- Remove legacy demo meetings only (old seed.sql).
-- Safe: matches exact title + meeting_date; does not touch other meetings.
-- Run in Supabase SQL editor or: psql $SUPABASE_DB_URL -f supabase/cleanup_demo_meetings.sql

begin;

create temp table demo_meeting_ids on commit drop as
select id
from meetings
where
  (title = 'March Greens Committee' and meeting_date = date '2025-03-12')
  or (title = 'April Strategic Planning' and meeting_date = date '2025-04-08')
  or (title = 'May Superintendent Sync' and meeting_date = date '2025-05-06');

delete from action_items
where source_meeting_id in (select id from demo_meeting_ids);

delete from institutional_decisions
where source_meeting_id in (select id from demo_meeting_ids);

delete from files
where linked_type = 'meeting'
  and linked_id in (select id from demo_meeting_ids);

delete from meetings
where id in (select id from demo_meeting_ids);

delete from committee_members
where full_name in (
  'Dwayne Carter',
  'Mike Sullivan',
  'Ryan Mitchell',
  'Stacey Nguyen',
  'Dwayne',
  'Stacey'
);

commit;
