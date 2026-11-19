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

  it('responde al preflight OPTIONS del origen permitido con cabeceras CORS', async () => {
    const app = createApp({ env: dummyEnv });
    const res = await request(app)
      .options('/api/admin/import?dryRun=1')
      .set('Origin', 'https://eval360-web.onrender.com')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://eval360-web.onrender.com');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('tolera una barra final en CORS_ORIGIN', async () => {
    const app = createApp({
      env: { ...dummyEnv, CORS_ORIGIN: 'https://eval360-web.onrender.com/' },
    });
    const res = await request(app).get('/health').set('Origin', 'https://eval360-web.onrender.com');

    expect(res.headers['access-control-allow-origin']).toBe('https://eval360-web.onrender.com');
  });

  it('admite varios orígenes separados por comas con espacios y barras finales', async () => {
    const app = createApp({
      env: {
        ...dummyEnv,
        CORS_ORIGIN:
          ' https://eval360-web.onrender.com/ , https://eval360-web-staging.onrender.com ',
      },
    });

    const primary = await request(app)
      .get('/health')
      .set('Origin', 'https://eval360-web.onrender.com');
    const staging = await request(app)
      .get('/health')
      .set('Origin', 'https://eval360-web-staging.onrender.com');

    expect(primary.headers['access-control-allow-origin']).toBe('https://eval360-web.onrender.com');
    expect(staging.headers['access-control-allow-origin']).toBe(
      'https://eval360-web-staging.onrender.com'
    );
  });
});
