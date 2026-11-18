begin;
select plan(23);

-- ============================================================================
-- Fixtures anonimizadas para la Fase 8 (resultados y exportación).
--
-- Equipo A: 3 activos (A1, A2, A3) + 1 inactivo (A4).
-- Equipo B: 2 activos (B1, B2).
--
-- Evaluaciones conocidas (todas dentro del mismo equipo):
--   E1  A2 -> A1 : 1,2,3,4,5,5  (suma 20, average 3.33 -> redondeo a 2 decimales)
--   E2  A3 -> A1 : 5,4,5,4,5,5  (suma 28, average 4.67)
--   E3  A2 -> A3 : 5,4,3,2,1,1  (suma 16, average 2.67) -> A2 acumula 2 envíos
--   E4  B1 -> B2 : 4,4,4,4,4,4  (average 4.00)
--   E5  B2 -> B1 : 2,2,2,2,2,2  (average 2.00)
-- ============================================================================

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, email_confirmed_at)
values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin-results@example.com', crypt('x', gen_salt('bf')), '{"role":"admin","must_change_password":false}', now());

insert into public.teams (id, name) values
  ('10000000-0000-0000-0000-0000000000a1', 'A'),
  ('10000000-0000-0000-0000-0000000000b1', 'B');

insert into public.participants (id, carnet, full_name, team_id, active) values
  ('20000000-0000-0000-0000-0000000000a1', '30000001', 'Participante A1', '10000000-0000-0000-0000-0000000000a1', true),
  ('20000000-0000-0000-0000-0000000000a2', '30000002', 'Participante A2', '10000000-0000-0000-0000-0000000000a1', true),
  ('20000000-0000-0000-0000-0000000000a3', '30000003', 'Participante A3', '10000000-0000-0000-0000-0000000000a1', true),
  ('20000000-0000-0000-0000-0000000000a4', '30000004', 'Participante A4 (inactivo)', '10000000-0000-0000-0000-0000000000a1', false),
  ('20000000-0000-0000-0000-0000000000b1', '30000005', 'Participante B1', '10000000-0000-0000-0000-0000000000b1', true),
  ('20000000-0000-0000-0000-0000000000b2', '30000006', 'Participante B2', '10000000-0000-0000-0000-0000000000b1', true);

insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6) values
  ('20000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 1, 2, 3, 4, 5, 5),
  ('20000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-0000000000a1', 5, 4, 5, 4, 5, 5),
  ('20000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-0000000000a1', 5, 4, 3, 2, 1, 1),
  ('20000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000b2', '10000000-0000-0000-0000-0000000000b1', 4, 4, 4, 4, 4, 4),
  ('20000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-0000000000b1', 2, 2, 2, 2, 2, 2);

-- helper: simular sesión de usuario autenticado (mismo patrón que rls.test.sql)
create or replace function pg_temp.claims_for(p_user_id uuid) returns text
language sql
security definer
set search_path = 'auth, pg_temp'
as $$
  select row_to_json(u)::text from (
    select u.id::text as sub, u.aud, u.role, u.raw_app_meta_data as app_metadata from auth.users u where u.id = p_user_id
  ) u
$$;

create or replace function pg_temp.login(p_user_id uuid) returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', pg_temp.claims_for(p_user_id), true);
  execute format('set local role %I', 'authenticated');
end;
$$;

-- El admin lee las vistas (RLS: solo admin puede ver teams/participants/vistas).
select pg_temp.login('00000000-0000-0000-0000-0000000000f1');
select is(app.is_admin(), true, 'el administrador autenticado es reconocido como admin');

-- === v_results ===
select is((select count(*) from public.v_results)::int, 6, 'el admin ve una fila por participante en v_results');

select is((select received_count from public.v_results where carnet = '30000001')::int, 2, 'A1 recibió 2 evaluaciones (received_count)');
select is((select avg_c1 from public.v_results where carnet = '30000001'), 3.00, 'A1 avg_c1 = (1+5)/2 = 3.00');
select is((select avg_c2 from public.v_results where carnet = '30000001'), 3.00, 'A1 avg_c2 = (2+4)/2 = 3.00');
select is((select avg_c3 from public.v_results where carnet = '30000001'), 4.00, 'A1 avg_c3 = (3+5)/2 = 4.00');
select is((select avg_c4 from public.v_results where carnet = '30000001'), 4.00, 'A1 avg_c4 = (4+4)/2 = 4.00');
select is((select avg_c5 from public.v_results where carnet = '30000001'), 5.00, 'A1 avg_c5 = (5+5)/2 = 5.00');
select is((select avg_c6 from public.v_results where carnet = '30000001'), 5.00, 'A1 avg_c6 = (5+5)/2 = 5.00');
select is((select final_average from public.v_results where carnet = '30000001'), 4.00, 'A1 final_average = media de los average recibidos (3.33 y 4.67) = 4.00');

select is((select received_count from public.v_results where carnet = '30000002')::int, 0, 'A2 no recibió evaluaciones');
select is((select final_average from public.v_results where carnet = '30000002'), null, 'final_average es NULL cuando no hay evaluaciones recibidas');

select is((select final_average from public.v_results where carnet = '30000003'), 2.67, 'A3 final_average = 2.67 (una sola evaluación recibida)');
select is((select final_average from public.v_results where carnet = '30000006'), 4.00, 'B2 final_average = 4.00');

-- === Columna generada evaluations.average (redondeo a 2 decimales) ===
select is((select average from public.evaluations where evaluator_id = '20000000-0000-0000-0000-0000000000a2' and evaluated_id = '20000000-0000-0000-0000-0000000000a1'), 3.33, '20/6 se redondea a 3.33 (suma no divisible entre 6)');
select is((select average from public.evaluations where evaluator_id = '20000000-0000-0000-0000-0000000000a3' and evaluated_id = '20000000-0000-0000-0000-0000000000a1'), 4.67, '28/6 se redondea a 4.67');

-- === v_progress ===
select is((select done_count from public.v_progress where carnet = '30000001')::int, 0, 'A1 no ha enviado evaluaciones (done_count = 0)');
select is((select done_count from public.v_progress where carnet = '30000002')::int, 2, 'A2 envió 2 evaluaciones (done_count > 1)');
select is((select done_count from public.v_progress where carnet = '30000003')::int, 1, 'A3 envió 1 evaluación (done_count = 1)');
select is((select expected_count from public.v_progress where carnet = '30000001')::int, 2, 'A1 expected_count = activos del equipo A (3) - 1 = 2');
select is((select expected_count from public.v_progress where carnet = '30000005')::int, 1, 'B1 expected_count = activos del equipo B (2) - 1 = 1');
select is((select expected_count from public.v_progress where carnet = '30000004')::int, 2, 'expected_count ignora a los inactivos (A4 también espera 2 del equipo A)');

-- === v_evaluation_detail ===
select is((select count(*) from public.v_evaluation_detail)::int, 5, 'el admin ve las 5 evaluaciones en v_evaluation_detail');

select * from finish();
rollback;
