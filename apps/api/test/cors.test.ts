import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

describe('CORS configuration', () => {
  const dummyEnv = {
    PORT: 10000,
    SUPABASE_URL: 'http://localhost:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
    CORS_ORIGIN: 'https://eval360-web.onrender.com',
    AUTH_EMAIL_DOMAIN: 'eval360.invalid',
  };

  it('permite peticiones desde el origen configurado en CORS_ORIGIN', async () => {
    const app = createApp({ env: dummyEnv });
    const res = await request(app).get('/health').set('Origin', 'https://eval360-web.onrender.com');

    expect(res.headers['access-control-allow-origin']).toBe('https://eval360-web.onrender.com');
  });

  it('no expone cabecera Access-Control-Allow-Origin a orígenes extraños', async () => {
    const app = createApp({ env: dummyEnv });
    const res = await request(app).get('/health').set('Origin', 'https://malicious-site.com');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
