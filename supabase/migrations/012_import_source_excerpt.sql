alter table action_items add column if not exists source_excerpt text;
alter table institutional_decisions add column if not exists source_excerpt text;
alter table meeting_topics add column if not exists source_excerpt text;
