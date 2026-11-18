import path from 'node:path';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../src/app.js';
import type { Env } from '../src/env.js';

const testEnv: Env = {
  PORT: 3000,
  SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  CORS_ORIGIN: 'http://localhost:5173',
  AUTH_EMAIL_DOMAIN: 'eval360.invalid',
};

const FIXTURES_DIR = path.join(__dirname, 'fixtures');

interface MockParticipant {
  id: string;
  user_id: string | null;
  carnet: string;
  full_name: string;
  team_id: string;
  year_label: string | null;
  career: string | null;
  phone: string | null;
  email: string | null;
  teams?: { name: string };
}

interface MockAuthUser {
  id: string;
  email: string;
  password?: string;
  app_metadata: Record<string, unknown>;
}

const MOCK_RESULTS_ROW = {
  participant_id: 'part-uuid-1',
  carnet: '20245138',
  full_name: 'Armando José Soto',
  team_name: '1',
  received_count: 1,
  avg_c1: 1,
  avg_c2: 2,
  avg_c3: 3,
  avg_c4: 4,
  avg_c5: 5,
  avg_c6: 5,
  final_average: 3.33,
};

const MOCK_DETAIL_ROW = {
  id: 'eval-uuid-1',
  evaluator_name: 'Otro Participante',
  evaluator_carnet: '20245139',
  evaluated_name: 'Armando José Soto',
  evaluated_carnet: '20245138',
  score_1: 1,
  score_2: 2,
  score_3: 3,
  score_4: 4,
  score_5: 5,
  score_6: 5,
  average: 3.33,
  submitted_at: '2026-11-18T12:00:00.000Z',
};

const MOCK_PROGRESS_ROW = {
  participant_id: 'part-uuid-1',
  carnet: '20245138',
  full_name: 'Armando José Soto',
  team_name: '1',
  done_count: 0,
  expected_count: 2,
};

function createMockAdminClient(initialData?: {
  participants?: MockParticipant[];
  users?: MockAuthUser[];
  results?: Array<Record<string, unknown>>;
  detail?: Array<Record<string, unknown>>;
  progress?: Array<Record<string, unknown>>;
}) {
  const teams: Array<{ id: string; name: string }> = [{ id: 'team-1', name: '1' }];
  const views: Record<string, Array<Record<string, unknown>>> = {
    v_results: initialData?.results ?? [MOCK_RESULTS_ROW],
    v_evaluation_detail: initialData?.detail ?? [MOCK_DETAIL_ROW],
    v_progress: initialData?.progress ?? [MOCK_PROGRESS_ROW],
  };
  const participants: MockParticipant[] = initialData?.participants
    ? [...initialData.participants]
    : [];
  const authUsers: MockAuthUser[] = initialData?.users
    ? [...initialData.users]
    : [
        {
          id: 'admin-id-1',
          email: 'admin@eval360.invalid',
          app_metadata: { role: 'admin' },
        },
        {
          id: 'user-part-1',
          email: '20245138@eval360.invalid',
          app_metadata: { role: 'participant' },
        },
      ];

  const client = {
    _authUsers: authUsers,
    _participants: participants,
    auth: {
      getUser: async (jwt: string) => {
        if (jwt === 'valid-admin-jwt') {
          return {
            data: {
              user: {
                id: 'admin-id-1',
                email: 'admin@eval360.invalid',
                app_metadata: { role: 'admin' },
              },
            },
            error: null,
          };
        }
        if (jwt === 'valid-participant-jwt') {
          return {
            data: {
              user: {
                id: 'user-part-1',
                email: '20245138@eval360.invalid',
                app_metadata: { role: 'participant' },
              },
            },
            error: null,
          };
        }
        return { data: { user: null }, error: new Error('Invalid JWT') };
      },
      admin: {
        createUser: async (params: {
          email: string;
          password?: string;
          email_confirm?: boolean;
          app_metadata?: Record<string, unknown>;
        }) => {
          const user: MockAuthUser = {
            id: `usr-${authUsers.length + 1}`,
            email: params.email,
            password: params.password,
            app_metadata: params.app_metadata ?? {},
          };
          authUsers.push(user);
          return { data: { user }, error: null };
        },
        listUsers: async () => ({
          data: { users: authUsers.map((u) => ({ ...u })) },
          error: null,
        }),
        updateUserById: async (
          uid: string,
          params: { password?: string; app_metadata?: Record<string, unknown> }
        ) => {
          const u = authUsers.find((usr) => usr.id === uid);
          if (!u) return { error: new Error('User not found'), data: null };
          if (params.password) u.password = params.password;
          if (params.app_metadata) u.app_metadata = params.app_metadata;
          return { data: { user: u }, error: null };
        },
      },
    },
    from: (table: string) => {
      if (table in views) {
        return {
          select: () => Promise.resolve({ data: views[table], error: null }),
        };
      }
      if (table === 'teams') {
        return {
          select: () => Promise.resolve({ data: teams, error: null }),
          insert: (records: Array<{ name: string }>) => {
            records.forEach((r) => teams.push({ id: `team-${teams.length + 1}`, name: r.name }));
            return {
              select: () => Promise.resolve({ data: teams, error: null }),
            };
          },
        };
      }
      if (table === 'participants') {
        return {
          select: () => {
            return {
              eq: (_col: string, val: string) => ({
                single: () => {
                  const p = participants.find((item) => item.id === val);
                  if (!p) return Promise.resolve({ data: null, error: new Error('Not found') });
                  return Promise.resolve({ data: { ...p }, error: null });
                },
              }),
              then: (resolve: (val: unknown) => void) => {
                const data = participants.map((p) => {
                  const t = teams.find((tm) => tm.id === p.team_id);
                  return { ...p, teams: t ? { name: t.name } : undefined };
                });
                return Promise.resolve({ data, error: null }).then(resolve);
              },
            };
          },
          upsert: (records: Array<Record<string, unknown>>) => {
            records.forEach((r) => {
              const p: MockParticipant = {
                id: `part-${participants.length + 1}`,
                user_id: null,
                carnet: String(r['carnet']),
                full_name: String(r['full_name']),
                team_id: String(r['team_id']),
                year_label: r['year_label'] ? String(r['year_label']) : null,
                career: r['career'] ? String(r['career']) : null,
                phone: r['phone'] ? String(r['phone']) : null,
                email: r['email'] ? String(r['email']) : null,
              };
              participants.push(p);
            });
            return {
              select: () => Promise.resolve({ data: participants, error: null }),
            };
          },
          update: (fields: Partial<MockParticipant>) => ({
            eq: (_col: string, val: string) => {
              const p = participants.find((item) => item.id === val);
              if (p) Object.assign(p, fields);
              return Promise.resolve({ error: null });
            },
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };

  return client as unknown as SupabaseClient & {
    _authUsers: MockAuthUser[];
    _participants: MockParticipant[];
  };
}

describe('Admin routes (/api/admin)', () => {
  it('POST /api/admin/import responde 401 si no hay token', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app).post('/api/admin/import');
    expect(res.status).toBe(401);
  });

  it('POST /api/admin/import responde 403 si el rol no es admin', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app)
      .post('/api/admin/import')
      .set('Authorization', 'Bearer valid-participant-jwt');
    expect(res.status).toBe(403);
  });

  it('GET /api/admin/export responde 401 si no hay token', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app).get('/api/admin/export');
    expect(res.status).toBe(401);
  });

  it('GET /api/admin/export responde 403 si el rol no es admin', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app)
      .get('/api/admin/export')
      .set('Authorization', 'Bearer valid-participant-jwt');
    expect(res.status).toBe(403);
  });

  it('POST /api/admin/import responde 400 si no se sube ningún archivo', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app)
      .post('/api/admin/import')
      .set('Authorization', 'Bearer valid-admin-jwt');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/archivo/i);
  });

  it('POST /api/admin/import?dryRun=1 con archivo válido devuelve vista previa y summary', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const filePath = path.join(FIXTURES_DIR, 'valid_32_participants.xlsx');

    const res = await request(app)
      .post('/api/admin/import?dryRun=1')
      .set('Authorization', 'Bearer valid-admin-jwt')
      .attach('file', filePath);

    expect(res.status).toBe(200);
    expect(res.body.summary).toBeDefined();
    expect(res.body.summary.total).toBe(32);
    expect(res.body.summary.new).toBe(32);
    expect(res.body.summary.errors).toBe(0);
    expect(res.body.rows).toHaveLength(32);
  });

  it('POST /api/admin/import responde 422 si falta la columna carnet', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const filePath = path.join(FIXTURES_DIR, 'missing_carnet_column.xlsx');

    const res = await request(app)
      .post('/api/admin/import')
      .set('Authorization', 'Bearer valid-admin-jwt')
      .attach('file', filePath);

    expect(res.status).toBe(422);
    expect(res.body.missingColumns).toContain('carnet');
  });

  it('POST /api/admin/participants/:id/reset-password responde 404 si el participante no existe', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app)
      .post('/api/admin/participants/non-existent-id/reset-password')
      .set('Authorization', 'Bearer valid-admin-jwt');

    expect(res.status).toBe(404);
  });

  it('POST /api/admin/participants/:id/reset-password restablece contraseña temporal y bandera must_change_password', async () => {
    const testParticipant: MockParticipant = {
      id: 'part-uuid-1',
      user_id: 'auth-user-uuid-1',
      carnet: '20245138',
      full_name: 'Armando José Soto',
      team_id: 'team-1',
      year_label: '2026',
      career: 'Ingeniería',
      phone: null,
      email: null,
    };
    const testAuthUser: MockAuthUser = {
      id: 'auth-user-uuid-1',
      email: '20245138@eval360.invalid',
      password: 'changedPassword123!',
      app_metadata: { role: 'participant', must_change_password: false },
    };

    const supabase = createMockAdminClient({
      participants: [testParticipant],
      users: [
        { id: 'admin-id-1', email: 'admin@eval360.invalid', app_metadata: { role: 'admin' } },
        testAuthUser,
      ],
    });
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app)
      .post('/api/admin/participants/part-uuid-1/reset-password')
      .set('Authorization', 'Bearer valid-admin-jwt');

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/restablecida/i);

    // Verificar en Supabase Auth
    const updatedUser = supabase._authUsers.find((u) => u.id === 'auth-user-uuid-1')!;
    expect(updatedUser.password).toBe('20245138Ar'); // Armando -> 'Ar'
    expect(updatedUser.app_metadata).toEqual({
      role: 'participant',
      must_change_password: true,
    });
  });

  it('GET /api/admin/export devuelve el .xlsx con cabeceras y cuerpo no vacío', async () => {
    const supabase = createMockAdminClient();
    const app = createApp({ supabaseAdmin: supabase, env: testEnv });

    const res = await request(app)
      .get('/api/admin/export')
      .set('Authorization', 'Bearer valid-admin-jwt')
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(res.headers['content-disposition']).toContain('resultados-360.xlsx');

    const body = res.body as Buffer;
    expect(Buffer.isBuffer(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
  });
});
