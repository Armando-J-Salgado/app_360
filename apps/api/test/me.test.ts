import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../src/app';

describe('POST /api/me/password', () => {
  const dummyEnv = {
    PORT: 10000,
    SUPABASE_URL: 'http://localhost:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
    CORS_ORIGIN: 'http://localhost:5173',
    AUTH_EMAIL_DOMAIN: 'eval360.invalid',
  };

  it('responde 401 si no hay token de autenticación', async () => {
    const app = createApp({ env: dummyEnv });
    const res = await request(app)
      .post('/api/me/password')
      .send({ newPassword: 'NuevaPassword123' });

    expect(res.status).toBe(401);
  });

  it('responde 400 si la contraseña no cumple requisitos mínimos (zod)', async () => {
    const mockSupabaseAdmin = {
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'user-1',
              email: '20245138@eval360.invalid',
              app_metadata: { role: 'participant', must_change_password: true },
            },
          },
          error: null,
        }),
      },
    } as unknown as SupabaseClient;

    const app = createApp({ supabaseAdmin: mockSupabaseAdmin, env: dummyEnv });

    // Muy corta
    const resShort = await request(app)
      .post('/api/me/password')
      .set('Authorization', 'Bearer valid-jwt')
      .send({ newPassword: 'corta' });

    expect(resShort.status).toBe(400);

    // Sin dígitos
    const resNoDigits = await request(app)
      .post('/api/me/password')
      .set('Authorization', 'Bearer valid-jwt')
      .send({ newPassword: 'sololetrassin' });

    expect(resNoDigits.status).toBe(400);
  });

  it('responde 400 si la nueva contraseña es idéntica a la contraseña temporal del participante', async () => {
    const mockSupabaseAdmin = {
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'part-uuid-1',
              email: '20245138@eval360.invalid',
              app_metadata: { role: 'participant', must_change_password: true },
            },
          },
          error: null,
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { carnet: '20245138', full_name: 'Armando José Salgado' },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const app = createApp({ supabaseAdmin: mockSupabaseAdmin, env: dummyEnv });

    // La contraseña temporal calculada para Armando Salgado con carnet 20245138 es '20245138Ar'
    const res = await request(app)
      .post('/api/me/password')
      .set('Authorization', 'Bearer valid-jwt')
      .send({ newPassword: '20245138Ar' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/distinta de la contraseña temporal/i);
  });

  it('actualiza la contraseña exitosamente y limpia la bandera must_change_password (200)', async () => {
    const updateUserByIdMock = vi.fn().mockResolvedValue({ data: {}, error: null });

    const mockSupabaseAdmin = {
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'part-uuid-1',
              email: '20245138@eval360.invalid',
              app_metadata: { role: 'participant', must_change_password: true },
            },
          },
          error: null,
        }),
        admin: {
          updateUserById: updateUserByIdMock,
        },
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { carnet: '20245138', full_name: 'Armando José Salgado' },
              error: null,
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const app = createApp({ supabaseAdmin: mockSupabaseAdmin, env: dummyEnv });

    const res = await request(app)
      .post('/api/me/password')
      .set('Authorization', 'Bearer valid-jwt')
      .send({ newPassword: 'MiPasswordSegura2026' });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/correctamente/i);

    // Debe invocar updateUserById pasando la contraseña nueva y must_change_password: false
    expect(updateUserByIdMock).toHaveBeenCalledWith('part-uuid-1', {
      password: 'MiPasswordSegura2026',
      app_metadata: {
        role: 'participant',
        must_change_password: false,
      },
    });
  });
});
