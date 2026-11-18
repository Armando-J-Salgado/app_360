import { describe, it, expect } from 'vitest';
import { validateEnv } from '../src/env';

describe('env module', () => {
  it('falla si faltan variables obligatorias (SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY)', () => {
    expect(() => validateEnv({})).toThrow();
    expect(() =>
      validateEnv({
        SUPABASE_URL: 'http://localhost:54321',
      })
    ).toThrow();
  });

  it('valida correctamente cuando se proveen las variables obligatorias', () => {
    const env = validateEnv({
      SUPABASE_URL: 'http://localhost:54321',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    });

    expect(env.SUPABASE_URL).toBe('http://localhost:54321');
    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe('test-service-key');
    expect(env.PORT).toBe(10000);
    expect(env.AUTH_EMAIL_DOMAIN).toBe('eval360.invalid');
  });

  it('permite sobrescribir PORT, CORS_ORIGIN y AUTH_EMAIL_DOMAIN', () => {
    const env = validateEnv({
      SUPABASE_URL: 'http://localhost:54321',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
      PORT: '8080',
      CORS_ORIGIN: 'https://eval360.onrender.com',
      AUTH_EMAIL_DOMAIN: 'mycustom.domain',
    });

    expect(env.PORT).toBe(8080);
    expect(env.CORS_ORIGIN).toBe('https://eval360.onrender.com');
    expect(env.AUTH_EMAIL_DOMAIN).toBe('mycustom.domain');
  });
});
