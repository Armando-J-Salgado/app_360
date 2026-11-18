create schema if not exists app;
grant usage on schema app to authenticated;

create or replace function app.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
$$;

create or replace function app.password_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'must_change_password')::boolean, false) = false
$$;

create or replace function app.current_participant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.participants where user_id = auth.uid() and active
$$;

revoke all on function app.is_admin() from public;
revoke all on function app.password_ok() from public;
revoke all on function app.current_participant_id() from public;
grant execute on function app.is_admin() to authenticated;
grant execute on function app.password_ok() to authenticated;
grant execute on function app.current_participant_id() to authenticated;

alter table public.teams enable row level security;
alter table public.teams force row level security;
alter table public.participants enable row level security;
alter table public.participants force row level security;
alter table public.evaluations enable row level security;
alter table public.evaluations force row level security;

create policy teams_admin_all on public.teams
  for all to authenticated
  using (app.is_admin())
  with check (app.is_admin());

create policy participants_admin_select on public.participants
  for select to authenticated
  using (app.is_admin());

create policy participants_admin_insert on public.participants
  for insert to authenticated
  with check (app.is_admin());

create policy participants_admin_update on public.participants
  for update to authenticated
  using (app.is_admin())
  with check (app.is_admin());

create policy participants_self_select on public.participants
  for select to authenticated
  using (user_id = auth.uid());

create policy evaluations_admin_select on public.evaluations
  for select to authenticated
  using (app.is_admin());

create policy evaluations_self_select on public.evaluations
  for select to authenticated
  using (evaluator_id = app.current_participant_id());

create policy evaluations_self_insert on public.evaluations
  for insert to authenticated
  with check (evaluator_id = app.current_participant_id() and app.password_ok());

revoke update, delete on public.evaluations from authenticated;
revoke all on public.teams from anon;
revoke all on public.participants from anon;
revoke all on public.evaluations from anon;
revoke truncate, references, trigger on public.teams, public.participants, public.evaluations from authenticated;
