import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomInt } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Checklist de ataques de PLAN.md §E ejecutada desde el cliente (supabase-js)
 * con JWT reales contra el stack local de Supabase. Replica lo que ya prueba
 * `supabase/tests/rls.test.sql`, pero de punta a punta (PostgREST + Auth).
 *
 * Se omite limpiamente si no hay stack local: la suite nunca rompe
 * `npm run verify` en un entorno sin Supabase.
 *
 * Variables (se obtienen con `npx supabase status -o json`):
 *   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
 * Las claves nunca se imprimen ni se versionan.
 */

const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? '';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const STACK_READY = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_ROLE_KEY);

if (!STACK_READY) {
  console.info(
    '[attacks.test] Suite omitido: faltan SUPABASE_URL, SUPABASE_ANON_KEY o SUPABASE_SERVICE_ROLE_KEY. ' +
      'Exporta las claves locales con `npx supabase status -o json` para ejecutar las pruebas de ataques.'
  );
}

const TEST_PASSWORD = 'Qa9-Temporal-123';
// 6 dígitos aleatorios: carnet = 9 + RUN_ID(6) + index(1) → 8 dígitos, único por ejecución.
const RUN_ID = String(randomInt(0, 1_000_000)).padStart(6, '0');

function scores(value: number): Record<string, number> {
  return {
    score_1: value,
    score_2: value,
    score_3: value,
    score_4: value,
    score_5: value,
    score_6: value,
  };
}

/** Afirma que PostgREST rechazó la operación con el SQLSTATE esperado. */
function expectRejected(result: { error: unknown }, code: string): void {
  const error = result.error as { code?: string; message?: string } | null;
  expect(
    error,
    `se esperaba el error ${code} pero la operación fue aceptada por la base de datos`
  ).not.toBeNull();
  expect(error?.code, `código recibido: ${error?.code} (${error?.message ?? 'sin mensaje'})`).toBe(
    code
  );
}

type Label = 'p1' | 'p2' | 'p3' | 'p4';

let service: SupabaseClient;
let p1: SupabaseClient;
let p2: SupabaseClient;
let p3: SupabaseClient;

let teamA: string;
let teamB: string;
const participantIds: string[] = [];
const userIds: string[] = [];
const ids: Partial<Record<Label, string>> = {};

async function createParticipant(opts: {
  label: Label;
  index: number;
  teamId: string;
  fullName: string;
  mustChangePassword: boolean;
}): Promise<{ userId: string; participantId: string; email: string }> {
  // Carnet sintético de 8 dígitos y email único por ejecución.
  const carnet = `9${RUN_ID}${opts.index}`;
  const email = `qa9.${RUN_ID}.${opts.index}@eval360.invalid`;

  const { data, error } = await service.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    app_metadata: {
      role: 'participant',
      must_change_password: opts.mustChangePassword,
    },
  });

  if (error || !data.user) {
    throw new Error(
      `No se pudo crear el usuario ${opts.label}: ${error?.message ?? 'sin usuario'}`
    );
  }

  userIds.push(data.user.id);

  const { data: row, error: participantError } = await service
    .from('participants')
    .insert({
      user_id: data.user.id,
      carnet,
      full_name: opts.fullName,
      team_id: opts.teamId,
      phone: `7000-00${opts.index}`,
      email,
    })
    .select('id')
    .single();

  if (participantError || !row) {
    throw new Error(
      `No se pudo crear el participante ${opts.label}: ${participantError?.message ?? 'sin fila'}`
    );
  }

  participantIds.push(row.id);
  ids[opts.label] = row.id;

  return { userId: data.user.id, participantId: row.id, email };
}

async function signIn(email: string): Promise<SupabaseClient> {
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { error } = await client.auth.signInWithPassword({ email, password: TEST_PASSWORD });

  if (error) {
    throw new Error(`No se pudo iniciar sesión como ${email}: ${error.message}`);
  }

  return client;
}

function evaluationPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    evaluator_id: ids.p1,
    evaluated_id: ids.p2,
    team_id: teamA,
    ...scores(4),
    ...overrides,
  };
}

async function clearEvaluations(): Promise<void> {
  const { error } = await service.from('evaluations').delete().in('evaluator_id', participantIds);

  if (error) {
    throw new Error(`No se pudieron limpiar las evaluaciones de prueba: ${error.message}`);
  }
}

/** Garantiza que exista la evaluación legítima P1 → P2 (idempotente entre tests). */
async function ensureLegitEvaluation(): Promise<void> {
  const { data, error } = await service
    .from('evaluations')
    .select('id')
    .eq('evaluator_id', ids.p1)
    .eq('evaluated_id', ids.p2)
    .maybeSingle();

  if (error) {
    throw new Error(`No se pudo consultar la evaluación de prueba: ${error.message}`);
  }

  if (data) return;

  const { error: insertError } = await p1.from('evaluations').insert(evaluationPayload());

  if (insertError) {
    throw new Error(`No se pudo preparar la evaluación legítima: ${insertError.message}`);
  }
}

describe.skipIf(!STACK_READY)('Ataques RLS end-to-end (PLAN §E)', () => {
  beforeAll(async () => {
    service = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: teams, error: teamsError } = await service
      .from('teams')
      .insert([{ name: `QA9 A ${RUN_ID}` }, { name: `QA9 B ${RUN_ID}` }])
      .select('id, name');

    if (teamsError || !teams || teams.length !== 2) {
      throw new Error(`No se pudieron crear los equipos de prueba: ${teamsError?.message}`);
    }

    teamA = teams[0].id;
    teamB = teams[1].id;

    // Equipo A: P1, P2 (normales) y P3 (contraseña temporal pendiente).
    const p1Data = await createParticipant({
      label: 'p1',
      index: 1,
      teamId: teamA,
      fullName: 'QA9 Participante Uno',
      mustChangePassword: false,
    });
    const p2Data = await createParticipant({
      label: 'p2',
      index: 2,
      teamId: teamA,
      fullName: 'QA9 Participante Dos',
      mustChangePassword: false,
    });
    const p3Data = await createParticipant({
      label: 'p3',
      index: 3,
      teamId: teamA,
      fullName: 'QA9 Participante Tres',
      mustChangePassword: true,
    });
    // Equipo B: P4, solo para comprobar el aislamiento entre equipos.
    await createParticipant({
      label: 'p4',
      index: 4,
      teamId: teamB,
      fullName: 'QA9 Participante Cuatro',
      mustChangePassword: false,
    });

    p1 = await signIn(p1Data.email);
    p2 = await signIn(p2Data.email);
    p3 = await signIn(p3Data.email);
  }, 60_000);

  afterAll(async () => {
    if (!service) return;

    const errors: string[] = [];
    const collect = (label: string, error: { message?: string } | null): void => {
      if (error) errors.push(`${label}: ${error.message ?? 'error desconocido'}`);
    };

    if (participantIds.length > 0) {
      // Limpieza con service_role: evaluations → participants → teams → auth.users.
      collect(
        'evaluations (evaluator_id)',
        (await service.from('evaluations').delete().in('evaluator_id', participantIds)).error
      );
      collect(
        'evaluations (evaluated_id)',
        (await service.from('evaluations').delete().in('evaluated_id', participantIds)).error
      );
      collect(
        'participants',
        (await service.from('participants').delete().in('id', participantIds)).error
      );
    }

    collect(
      'teams',
      (await service.from('teams').delete().in('id', [teamA, teamB].filter(Boolean))).error
    );

    for (const userId of userIds) {
      const { error } = await service.auth.admin.deleteUser(userId);
      collect(`auth.user ${userId}`, error);
    }

    if (errors.length > 0) {
      throw new Error(`La limpieza de la suite de ataques falló:\n- ${errors.join('\n- ')}`);
    }
  }, 60_000);

  it('9a. P1 no ve ninguna evaluación antes de evaluar (0 filas)', async () => {
    await clearEvaluations();

    const { data, error } = await p1.from('evaluations').select('id');

    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  }, 30_000);

  it('1. rechaza un evaluator_id de otra persona', async () => {
    const { error } = await p1
      .from('evaluations')
      .insert(evaluationPayload({ evaluator_id: ids.p2, evaluated_id: ids.p1 }));

    expectRejected({ error }, '42501');
  }, 30_000);

  it('2. rechaza evaluar a alguien de otro equipo (FK compuesta)', async () => {
    const { error } = await p1
      .from('evaluations')
      .insert(evaluationPayload({ evaluated_id: ids.p4 }));

    expectRejected({ error }, '23503');
  }, 30_000);

  it('3. rechaza un team_id falso', async () => {
    const { error } = await p1
      .from('evaluations')
      .insert(evaluationPayload({ team_id: '00000000-0000-4000-8000-000000000000' }));

    expectRejected({ error }, '23503');
  }, 30_000);

  it('4. rechaza la autoevaluación (CHECK)', async () => {
    const { error } = await p1
      .from('evaluations')
      .insert(evaluationPayload({ evaluated_id: ids.p1 }));

    expectRejected({ error }, '23514');
  }, 30_000);

  it('5. rechaza el duplicado / reenvío del mismo par', async () => {
    await ensureLegitEvaluation();

    const { error } = await p1.from('evaluations').insert(evaluationPayload());

    expectRejected({ error }, '23505');
  }, 30_000);

  it('8. rechaza puntajes 0, 6 o nulos', async () => {
    for (const badScore of [{ score_1: 0 }, { score_2: 6 }]) {
      const { error } = await p1.from('evaluations').insert(evaluationPayload({ ...badScore }));
      expectRejected({ error }, '23514');
    }

    const { error } = await p1.from('evaluations').insert(evaluationPayload({ score_6: null }));
    expectRejected({ error }, '23502');
  }, 30_000);

  it('caso legítimo: P1 inserta una evaluación válida de P2 (6 puntajes 1..5)', async () => {
    await clearEvaluations();

    const { data, error } = await p1
      .from('evaluations')
      .insert(evaluationPayload())
      .select('id, evaluator_id, evaluated_id, average');

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0].evaluator_id).toBe(ids.p1);
    expect(data?.[0].evaluated_id).toBe(ids.p2);
    expect(Number(data?.[0].average)).toBe(4);
  }, 30_000);

  it('5b. el reenvío posterior del mismo par falla con 23505', async () => {
    await ensureLegitEvaluation();

    const { error } = await p1.from('evaluations').insert(evaluationPayload({ ...scores(1) }));

    expectRejected({ error }, '23505');
  }, 30_000);

  it('6. rechaza UPDATE de una evaluación enviada', async () => {
    const { error } = await p1
      .from('evaluations')
      .update({ score_1: 1 })
      .eq('evaluator_id', ids.p1);

    expectRejected({ error }, '42501');
  }, 30_000);

  it('7. rechaza DELETE de una evaluación enviada', async () => {
    const { error } = await p1.from('evaluations').delete().eq('evaluator_id', ids.p1);

    expectRejected({ error }, '42501');
  }, 30_000);

  it('9b. P1 solo ve sus propias evaluaciones (ni las recibidas ni las ajenas)', async () => {
    await clearEvaluations();
    await ensureLegitEvaluation();

    // P2 evalúa a P1: P1 no debe poder leer esa evaluación "recibida".
    const { error: p2Error } = await p2
      .from('evaluations')
      .insert(evaluationPayload({ evaluator_id: ids.p2, evaluated_id: ids.p1, team_id: teamA }));
    expect(p2Error).toBeNull();

    const { data, error } = await p1.from('evaluations').select('id, evaluator_id, evaluated_id');

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0].evaluator_id).toBe(ids.p1);
    expect(data?.[0].evaluated_id).toBe(ids.p2);
  }, 30_000);

  it('10. rechaza evaluar con must_change_password activo', async () => {
    const { error } = await p3
      .from('evaluations')
      .insert(evaluationPayload({ evaluator_id: ids.p3, evaluated_id: ids.p1 }));

    expectRejected({ error }, '42501');
  }, 30_000);

  it('11. participants solo devuelve la fila propia (sin datos personales de otros)', async () => {
    const { data, error } = await p1.from('participants').select('id, carnet, phone, email');

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0].id).toBe(ids.p1);

    const { data: otherRows, error: otherError } = await p1
      .from('participants')
      .select('phone, email, carnet')
      .eq('id', ids.p2);

    expect(otherError).toBeNull();
    expect(otherRows).toHaveLength(0);
  }, 30_000);

  it('12. get_my_teammates solo devuelve P2/P3 y ninguna columna personal', async () => {
    const { data, error } = await p1.rpc('get_my_teammates');

    expect(error).toBeNull();

    const rows = (data ?? []) as Array<Record<string, unknown>>;
    const returnedIds = rows.map((row) => row.id).sort();
    const expectedIds = [ids.p2, ids.p3].sort();

    expect(returnedIds).toEqual(expectedIds);
    expect(returnedIds).not.toContain(ids.p1);
    expect(returnedIds).not.toContain(ids.p4);

    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(['already_evaluated', 'full_name', 'id']);
      expect(JSON.stringify(row)).not.toContain('7000-');
    }
  }, 30_000);
});
