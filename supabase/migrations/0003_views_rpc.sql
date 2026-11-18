create view public.v_results
with (security_invoker = true) as
select
  p.id as participant_id,
  p.carnet,
  p.full_name,
  t.name as team_name,
  count(e.id) as received_count,
  avg(e.score_1) as avg_c1,
  avg(e.score_2) as avg_c2,
  avg(e.score_3) as avg_c3,
  avg(e.score_4) as avg_c4,
  avg(e.score_5) as avg_c5,
  avg(e.score_6) as avg_c6,
  avg(e.average) as final_average
from public.participants p
join public.teams t on t.id = p.team_id
left join public.evaluations e on e.evaluated_id = p.id
group by p.id, p.carnet, p.full_name, t.name;

create view public.v_progress
with (security_invoker = true) as
select
  p.id as participant_id,
  p.carnet,
  p.full_name,
  t.name as team_name,
  count(e.id) as done_count,
  (
    select count(*) - 1
    from public.participants p2
    where p2.team_id = p.team_id and p2.active
  ) as expected_count
from public.participants p
join public.teams t on t.id = p.team_id
left join public.evaluations e on e.evaluator_id = p.id
group by p.id, p.carnet, p.full_name, t.name, p.team_id;

create view public.v_evaluation_detail
with (security_invoker = true) as
select
  e.id,
  ev.id as evaluator_id,
  ev.full_name as evaluator_name,
  ev.carnet as evaluator_carnet,
  ed.id as evaluated_id,
  ed.full_name as evaluated_name,
  ed.carnet as evaluated_carnet,
  e.score_1,
  e.score_2,
  e.score_3,
  e.score_4,
  e.score_5,
  e.score_6,
  e.average,
  e.submitted_at
from public.evaluations e
join public.participants ev on ev.id = e.evaluator_id
join public.participants ed on ed.id = e.evaluated_id;

grant select on public.v_results to authenticated;
grant select on public.v_progress to authenticated;
grant select on public.v_evaluation_detail to authenticated;
revoke all on public.v_results, public.v_progress, public.v_evaluation_detail from anon;

create or replace function public.get_my_teammates()
returns table (id uuid, full_name text, already_evaluated boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    p.full_name,
    exists(
      select 1 from public.evaluations e
      where e.evaluator_id = app.current_participant_id() and e.evaluated_id = p.id
    ) as already_evaluated
  from public.participants p
  where p.team_id = (select team_id from public.participants where id = app.current_participant_id())
    and p.active
    and p.id <> app.current_participant_id()
$$;

revoke all on function public.get_my_teammates() from public;
grant execute on function public.get_my_teammates() to authenticated;
