import { describe, it, expect } from 'vitest';
import request from 'supertest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../src/app';

describe('auth middleware (requireUser & requireAdmin)', () => {
  const dummyEnv = {
    PORT: 10000,
    SUPABASE_URL: 'http://localhost:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
    CORS_ORIGIN: 'http://localhost:5173',
    AUTH_EMAIL_DOMAIN: 'eval360.invalid',
  };

  it('responde 401 si no se envía el header Authorization en ruta protegida', async () => {
    const app = createApp({ env: dummyEnv });
    const res = await request(app).get('/api/admin/ping');

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('responde 401 si el token es inválido o no existe en Supabase Auth', async () => {
    const mockSupabaseAdmin = {
      auth: {
        getUser: async () => ({
          data: { user: null },
          error: { message: 'Invalid JWT' },
        }),
      },
    } as unknown as SupabaseClient;

    const app = createApp({ supabaseAdmin: mockSupabaseAdmin, env: dummyEnv });
    const res = await request(app)
      .get('/api/admin/ping')
      .set('Authorization', 'Bearer invalid-token');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('responde 403 si un usuario con rol "participant" intenta acceder a ruta admin', async () => {
    const mockSupabaseAdmin = {
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'user-part-1',
              email: '20245138@eval360.invalid',
              app_metadata: { role: 'participant' },
            },
          },
          error: null,
        }),
      },
    } as unknown as SupabaseClient;

    const app = createApp({ supabaseAdmin: mockSupabaseAdmin, env: dummyEnv });
    const res = await request(app)
      .get('/api/admin/ping')
      .set('Authorization', 'Bearer participant-token');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('permite el acceso (200) a un usuario con rol "admin" a ruta admin', async () => {
    const mockSupabaseAdmin = {
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: 'admin-1',
              email: 'admin@example.com',
              app_metadata: { role: 'admin' },
            },
          },
          error: null,
        }),
      },
    } as unknown as SupabaseClient;

    const app = createApp({ supabaseAdmin: mockSupabaseAdmin, env: dummyEnv });
    const res = await request(app)
      .get('/api/admin/ping')
      .set('Authorization', 'Bearer admin-token');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
