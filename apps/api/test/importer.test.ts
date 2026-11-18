import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { importParticipants, MissingRequiredColumnsError } from '../src/services/importer.js';

interface MockTeam {
  id: string;
  name: string;
}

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
  app_metadata?: Record<string, unknown>;
}

function createInMemorySupabase() {
  const teams: MockTeam[] = [];
  const participants: MockParticipant[] = [];
  const authUsers: MockAuthUser[] = [];

  const client = {
    _teams: teams,
    _participants: participants,
    _authUsers: authUsers,
    from: (table: string) => {
      if (table === 'teams') {
        return {
          select: () => {
            return Promise.resolve({
              data: teams.map((t) => ({ ...t })),
              error: null,
            });
          },
          insert: (records: Array<{ name: string }>) => {
            const inserted = records.map((r) => {
              const newT: MockTeam = { id: `team-${teams.length + 1}`, name: r.name };
              teams.push(newT);
              return newT;
            });
            return {
              select: () => Promise.resolve({ data: inserted, error: null }),
            };
          },
        };
      }
      if (table === 'participants') {
        return {
          select: () => {
            const data = participants.map((p) => {
              const t = teams.find((tm) => tm.id === p.team_id);
              return {
                ...p,
                teams: t ? { name: t.name } : undefined,
              };
            });
            return Promise.resolve({ data, error: null });
          },
          upsert: (
            records: Array<{
              carnet: string;
              full_name: string;
              team_id: string;
              year_label?: string | null;
              career?: string | null;
              phone?: string | null;
              email?: string | null;
            }>
          ) => {
            const result: MockParticipant[] = [];
            for (const r of records) {
              const existingIdx = participants.findIndex((p) => p.carnet === r.carnet);
              if (existingIdx >= 0) {
                const existing = participants[existingIdx]!;
                existing.full_name = r.full_name;
                existing.team_id = r.team_id;
                existing.year_label = r.year_label ?? null;
                existing.career = r.career ?? null;
                existing.phone = r.phone ?? null;
                existing.email = r.email ?? null;
                result.push(existing);
              } else {
                const newP: MockParticipant = {
                  id: `part-${participants.length + 1}`,
                  user_id: null,
                  carnet: r.carnet,
                  full_name: r.full_name,
                  team_id: r.team_id,
                  year_label: r.year_label ?? null,
                  career: r.career ?? null,
                  phone: r.phone ?? null,
                  email: r.email ?? null,
                };
                participants.push(newP);
                result.push(newP);
              }
            }
            return {
              select: () => Promise.resolve({ data: result, error: null }),
            };
          },
          update: (fields: Partial<MockParticipant>) => ({
            eq: (_col: string, val: string) => {
              const p = participants.find((item) => item.id === val);
              if (p) {
                Object.assign(p, fields);
              }
              return Promise.resolve({ error: null });
            },
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
    auth: {
      admin: {
        createUser: async (params: {
          email: string;
          password?: string;
          email_confirm?: boolean;
          app_metadata?: Record<string, unknown>;
        }) => {
          if (authUsers.some((u) => u.email === params.email)) {
            return {
              data: null,
              error: new Error('User already registered'),
            };
          }
          const newUser: MockAuthUser = {
            id: `usr-${authUsers.length + 1}`,
            email: params.email,
            password: params.password,
            app_metadata: params.app_metadata,
          };
          authUsers.push(newUser);
          return {
            data: { user: newUser },
            error: null,
          };
        },
        listUsers: async () => {
          return {
            data: { users: authUsers.map((u) => ({ ...u })) },
            error: null,
          };
        },
        updateUserById: async (
          uid: string,
          params: { password?: string; app_metadata?: Record<string, unknown> }
        ) => {
          const u = authUsers.find((usr) => usr.id === uid);
          if (!u) return { error: new Error('User not found') };
          if (params.password) u.password = params.password;
          if (params.app_metadata) u.app_metadata = params.app_metadata;
          return { data: { user: u }, error: null };
        },
      },
    },
  };

  return client as unknown as SupabaseClient & {
    _teams: MockTeam[];
    _participants: MockParticipant[];
    _authUsers: MockAuthUser[];
  };
}

const FIXTURES_DIR = path.join(__dirname, 'fixtures');

describe('importer service', () => {
  it('lanza MissingRequiredColumnsError (422) si falta la columna Carnet', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'missing_carnet_column.xlsx'));
    const supabase = createInMemorySupabase();

    await expect(
      importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase })
    ).rejects.toThrow(MissingRequiredColumnsError);

    try {
      await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
    } catch (err: unknown) {
      const error = err as MissingRequiredColumnsError;
      expect(error.statusCode).toBe(422);
      expect(error.missingColumns).toContain('carnet');
    }
  });

  it('lanza MissingRequiredColumnsError (422) con múltiples columnas faltantes', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'missing_required_columns.xlsx'));
    const supabase = createInMemorySupabase();

    try {
      await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
      expect.fail('Debería haber lanzado error');
    } catch (err: unknown) {
      const error = err as MissingRequiredColumnsError;
      expect(error.statusCode).toBe(422);
      expect(error.missingColumns).toContain('nombre');
      expect(error.missingColumns).toContain('carnet');
      expect(error.missingColumns).toContain('equipo');
    }
  });

  it('detecta duplicados dentro del archivo y los marca como error', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'duplicate_carnet.xlsx'));
    const supabase = createInMemorySupabase();

    const report = await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
    expect(report.summary.errors).toBe(1);
    expect(report.summary.new).toBe(2);

    const dupRow = report.rows.find((r) => r.row === 4);
    expect(dupRow).toBeDefined();
    expect(dupRow?.status).toBe('error');
    expect(dupRow?.messages.some((m) => m.toLowerCase().includes('duplicado'))).toBe(true);
  });

  it('detecta carnets inválidos (no numéricos o longitud distinta de 8) y marca error', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'invalid_carnet.xlsx'));
    const supabase = createInMemorySupabase();

    const report = await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
    expect(report.summary.errors).toBe(2);
    expect(report.rows.every((r) => r.status === 'error')).toBe(true);
  });

  it('detecta equipo vacío y marca error', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'empty_team.xlsx'));
    const supabase = createInMemorySupabase();

    const report = await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
    expect(report.summary.errors).toBe(1);
    expect(report.rows[0]?.status).toBe('error');
    expect(report.rows[0]?.messages.some((m) => m.toLowerCase().includes('equipo'))).toBe(true);
  });

  it('colapsa espacios en blanco y normaliza nombres y carnet', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'spaces_in_names.xlsx'));
    const supabase = createInMemorySupabase();

    const report = await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
    expect(report.summary.errors).toBe(0);
    expect(report.summary.new).toBe(1);
    expect(report.rows[0]?.carnet).toBe('20240001');
    expect(report.rows[0]?.name).toBe('Ana María García López');
    expect(report.rows[0]?.team).toBe('1');
  });

  it('dryRun sobre fixture válida de 32 participantes da 32 new, 3 equipos y 0 errores sin escribir en BD', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'valid_32_participants.xlsx'));
    const supabase = createInMemorySupabase();

    const report = await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });

    expect(report.summary).toEqual({
      total: 32,
      new: 32,
      update: 0,
      unchanged: 0,
      errors: 0,
      teams: 3,
      accountsCreated: 0,
    });
    expect(report.rows).toHaveLength(32);
    expect(report.rows.every((r) => r.status === 'new')).toBe(true);

    // No se debe haber insertado nada en la BD
    expect(supabase._teams).toHaveLength(0);
    expect(supabase._participants).toHaveLength(0);
    expect(supabase._authUsers).toHaveLength(0);
  });

  it('importación real (dryRun: false) crea 3 equipos, 32 participantes y 32 cuentas de Auth con tempPassword', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'valid_32_participants.xlsx'));
    const supabase = createInMemorySupabase();

    const report = await importParticipants(buffer, { dryRun: false, supabaseAdmin: supabase });

    expect(report.summary).toEqual({
      total: 32,
      new: 32,
      update: 0,
      unchanged: 0,
      errors: 0,
      teams: 3,
      accountsCreated: 32,
    });
    expect(supabase._teams).toHaveLength(3);
    expect(supabase._participants).toHaveLength(32);
    expect(supabase._authUsers).toHaveLength(32);

    // Verificar que cada participante tiene user_id vinculado
    expect(supabase._participants.every((p) => p.user_id !== null)).toBe(true);

    // Verificar contraseña temporal y app_metadata del primer usuario
    const firstUser = supabase._authUsers[0]!;
    expect(firstUser.email).toBe('20240001@eval360.invalid');
    expect(firstUser.password).toBe('20240001Ca'); // Carlos -> 'Ca'
    expect(firstUser.app_metadata).toEqual({
      role: 'participant',
      must_change_password: true,
    });
  });

  it('idempotencia: una segunda importación sobre la misma BD da 32 unchanged y 0 cuentas nuevas', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'valid_32_participants.xlsx'));
    const supabase = createInMemorySupabase();

    // Primera importación
    await importParticipants(buffer, { dryRun: false, supabaseAdmin: supabase });
    expect(supabase._participants).toHaveLength(32);
    expect(supabase._authUsers).toHaveLength(32);

    // Segunda importación (idéntica)
    const secondReport = await importParticipants(buffer, {
      dryRun: false,
      supabaseAdmin: supabase,
    });

    expect(secondReport.summary).toEqual({
      total: 32,
      new: 0,
      update: 0,
      unchanged: 32,
      errors: 0,
      teams: 3,
      accountsCreated: 0,
    });
    expect(secondReport.rows.every((r) => r.status === 'unchanged')).toBe(true);
    expect(supabase._participants).toHaveLength(32);
    expect(supabase._authUsers).toHaveLength(32);
  });

  it('detecta actualizaciones (update) cuando los datos de un participante cambian', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'valid_32_participants.xlsx'));
    const supabase = createInMemorySupabase();

    // Primera importación
    await importParticipants(buffer, { dryRun: false, supabaseAdmin: supabase });

    // Modificar un participante en la BD (ej. cambia de teléfono o carrera)
    const p1 = supabase._participants.find((p) => p.carnet === '20240001')!;
    p1.phone = '99999999';

    // dryRun de reimportación
    const report = await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
    expect(report.summary.update).toBe(1);
    expect(report.summary.unchanged).toBe(31);

    const updatedRow = report.rows.find((r) => r.carnet === '20240001');
    expect(updatedRow?.status).toBe('update');
  });

  it('reintento de cuenta existente: si el usuario ya existe en Auth, lo busca y vincula el user_id', async () => {
    const buffer = fs.readFileSync(path.join(FIXTURES_DIR, 'valid_32_participants.xlsx'));
    const supabase = createInMemorySupabase();

    // Precrear un usuario en Auth
    supabase._authUsers.push({
      id: 'pre-existing-user-1',
      email: '20240001@eval360.invalid',
      app_metadata: { role: 'participant', must_change_password: true },
    });

    const report = await importParticipants(buffer, { dryRun: false, supabaseAdmin: supabase });

    expect(report.summary.errors).toBe(0);
    expect(report.summary.accountsCreated).toBe(31); // 31 nuevos + 1 preexistente vinculado
    const p1 = supabase._participants.find((p) => p.carnet === '20240001')!;
    expect(p1.user_id).toBe('pre-existing-user-1');
  });

  it('dryRun sobre el archivo real datos/usuarios.xlsx da 32 new, 3 equipos y 0 errores', async () => {
    const realPath = path.resolve(__dirname, '../../../datos/usuarios.xlsx');
    if (!fs.existsSync(realPath)) {
      return;
    }
    const buffer = fs.readFileSync(realPath);
    const supabase = createInMemorySupabase();
    const report = await importParticipants(buffer, { dryRun: true, supabaseAdmin: supabase });
    expect(report.summary.total).toBe(32);
    expect(report.summary.new).toBe(32);
    expect(report.summary.errors).toBe(0);
    expect(report.summary.teams).toBe(3);
  });
});
