-- Harden public.profiles access: role constraint, signup search_path, SELECT-own RLS.
-- Authenticated/anon clients cannot insert, update, or delete profiles (Model 1).

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('committee', 'chair', 'admin'));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$;

revoke all on table public.profiles from public;
revoke all on table public.profiles from anon;
revoke all on table public.profiles from authenticated;

grant select on table public.profiles to authenticated;

alter table public.profiles enable row level security;

create policy "authenticated_select_own_profile"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());
