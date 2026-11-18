begin;
select plan(37);

-- Fixtures: 2 equipos, 4 participantes (3 en equipo A, 1 en equipo B), con auth.users vinculados
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, email_confirmed_at)
values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a1@example.com', crypt('x', gen_salt('bf')), '{"role":"participant","must_change_password":false}', now()),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a2@example.com', crypt('x', gen_salt('bf')), '{"role":"participant","must_change_password":false}', now()),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a3@example.com', crypt('x', gen_salt('bf')), '{"role":"participant","must_change_password":true}', now()),
  ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b1@example.com', crypt('x', gen_salt('bf')), '{"role":"participant","must_change_password":false}', now()),
  ('00000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@example.com', crypt('x', gen_salt('bf')), '{"role":"admin","must_change_password":false}', now());

insert into public.teams (id, name) values
  ('10000000-0000-0000-0000-000000000001', 'A'),
  ('10000000-0000-0000-0000-000000000002', 'B');

insert into public.participants (id, user_id, carnet, full_name, team_id) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '10000001', 'Participante A1', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '10000002', 'Participante A2', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', '10000003', 'Participante A3 (pwd pendiente)', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004', '10000004', 'Participante B1', '10000000-0000-0000-0000-000000000002');

-- helper: simular sesión de usuario autenticado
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

-- === Helpers SQL ===
select pg_temp.login('00000000-0000-0000-0000-000000000001');
select is(app.current_participant_id(), '20000000-0000-0000-0000-000000000001'::uuid, 'current_participant_id devuelve el id del usuario autenticado');
select is(app.is_admin(), false, 'is_admin es falso para un participante');
select is(app.password_ok(), true, 'password_ok es verdadero si must_change_password es false');

select pg_temp.login('00000000-0000-0000-0000-000000000003');
select is(app.password_ok(), false, 'password_ok es falso si must_change_password es true');

select pg_temp.login('00000000-0000-0000-0000-000000000009');
select is(app.is_admin(), true, 'is_admin es verdadero para el admin');

-- === RLS: participants ===
select pg_temp.login('00000000-0000-0000-0000-000000000001');
select is((select count(*) from public.participants)::int, 1, 'un participante solo ve su propia fila en participants');

select pg_temp.login('00000000-0000-0000-0000-000000000009');
select is((select count(*) from public.participants)::int, 4, 'el admin ve todas las filas de participants');

-- === Evaluación legítima (A1 evalúa a A2) ===
select pg_temp.login('00000000-0000-0000-0000-000000000001');
select lives_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',5,5,5,5,5,5)$$,
  'un participante legítimo inserta 1 evaluación a un compañero de su equipo'
);
select is((select average from public.evaluations where evaluator_id = '20000000-0000-0000-0000-000000000001'), 5.00, 'average se calcula correctamente (promedio de los 6 puntajes)');

-- Ataque: evaluator_id de otra persona
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',3,3,3,3,3,3)$$,
  '42501',
  null,
  'no se puede insertar una evaluación con evaluator_id de otra persona'
);

-- Ataque: evaluado de otro equipo (team_id del evaluador, evaluado de otro equipo)
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001',3,3,3,3,3,3)$$,
  '23503', null,
  'no se puede evaluar a alguien de otro equipo (FK compuesta)'
);

-- Ataque: team_id falso
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000002',3,3,3,3,3,3)$$,
  '23503', null,
  'no se puede insertar con un team_id falso'
);

-- Ataque: autoevaluación
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',3,3,3,3,3,3)$$,
  '23514', null,
  'no se puede autoevaluar'
);

-- Ataque: duplicado / reenvío
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',1,1,1,1,1,1)$$,
  '23505',
  null,
  'no se puede duplicar una evaluación (evaluator_id, evaluated_id)'
);

-- Ataque: puntaje fuera de rango (evaluador legítimo A1 -> A3, falla solo por el CHECK)
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001',6,1,1,1,1,1)$$,
  '23514', null,
  'un puntaje 6 es rechazado por el CHECK 1..5'
);
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001',0,1,1,1,1,1)$$,
  '23514', null,
  'un puntaje 0 es rechazado por el CHECK 1..5'
);
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001',null,1,1,1,1,1)$$,
  '23502', null,
  'un puntaje nulo es rechazado (NOT NULL)'
);

-- Ataque: editar una evaluación propia
select throws_ok(
  $$update public.evaluations set score_1 = 1 where evaluator_id = '20000000-0000-0000-0000-000000000001'$$,
  '42501', null,
  'una evaluación no se puede editar una vez enviada'
);

-- Ataque: borrar una evaluación propia
select throws_ok(
  $$delete from public.evaluations where evaluator_id = '20000000-0000-0000-0000-000000000001'$$,
  '42501', null,
  'una evaluación no se puede borrar'
);

-- Ataque: TRUNCATE ignora RLS, debe estar revocado
select throws_ok($$truncate public.evaluations$$, '42501', null, 'un participante no puede truncar evaluations');
select throws_ok($$truncate public.participants cascade$$, '42501', null, 'un participante no puede truncar participants');
select throws_ok($$truncate public.teams cascade$$, '42501', null, 'un participante no puede truncar teams');

-- Ataque: leer evaluaciones ajenas (A2 intenta ver lo que A1 envió hacia A2 como "recibida")
select pg_temp.login('00000000-0000-0000-0000-000000000002');
select is((select count(*) from public.evaluations)::int, 0, 'un participante no puede leer las evaluaciones que recibió ni las ajenas');

-- Ataque: evaluar sin haber cambiado la contraseña temporal
select pg_temp.login('00000000-0000-0000-0000-000000000003');
select throws_ok(
  $$insert into public.evaluations (evaluator_id, evaluated_id, team_id, score_1, score_2, score_3, score_4, score_5, score_6)
    values ('20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',3,3,3,3,3,3)$$,
  '42501',
  null,
  'no se puede evaluar con la bandera must_change_password activa'
);

-- Ataque: leer datos personales de compañeros vía participants (solo RPC debe exponer el nombre)
select pg_temp.login('00000000-0000-0000-0000-000000000001');
select is((select count(*) from public.participants where id <> '20000000-0000-0000-0000-000000000001')::int, 0, 'un participante no puede leer las filas de participants de sus compañeros directamente');

-- RPC get_my_teammates: solo nombre + already_evaluated, excluyéndose a sí mismo
select set_eq(
  $$select id from public.get_my_teammates()$$,
  $$values ('20000000-0000-0000-0000-000000000002'::uuid), ('20000000-0000-0000-0000-000000000003'::uuid)$$,
  'get_my_teammates devuelve solo a los compañeros activos del equipo, excluyendo a quien llama'
);
select is((select already_evaluated from public.get_my_teammates() where id = '20000000-0000-0000-0000-000000000002'), true, 'get_my_teammates marca already_evaluated = true para quien ya fue evaluado');

-- === Ataque: rol admin falso (un participante no puede ver las vistas de resultados, incluye RLS de teams) ===
select is((select count(*) from public.v_results)::int, 0, 'un participante no puede leer v_results (RLS de teams solo permite admin)');

-- === Admin: lectura de vistas ===
select pg_temp.login('00000000-0000-0000-0000-000000000009');
select is((select count(*) from public.v_results)::int, 4, 'el admin lee v_results completa');
select is((select final_average from public.v_results where participant_id = '20000000-0000-0000-0000-000000000002'), 5.00, 'v_results calcula el promedio final correctamente');
select is((select count(*) from public.v_evaluation_detail)::int, 1, 'el admin lee v_evaluation_detail');
select is((select count(*) from public.v_progress where done_count > 0)::int, 1, 'v_progress refleja el avance del evaluador');

-- El admin tampoco puede editar ni borrar evaluaciones
select throws_ok($$update public.evaluations set score_1 = 1$$, '42501', null, 'el admin no puede editar evaluaciones');
select throws_ok($$delete from public.evaluations$$, '42501', null, 'el admin no puede borrar evaluaciones');

-- anon sin privilegios sobre las vistas
set local role anon;
select throws_ok($$select * from public.v_results$$, '42501', null, 'anon no puede leer v_results');
select throws_ok($$select * from public.v_progress$$, '42501', null, 'anon no puede leer v_progress');
select throws_ok($$select * from public.v_evaluation_detail$$, '42501', null, 'anon no puede leer v_evaluation_detail');
reset role;

select * from finish();
rollback;
