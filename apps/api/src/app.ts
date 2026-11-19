import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { type Env, getEnv } from './env.js';
import { createSupabaseAdmin } from './supabase.js';
import { createRequireUser, requireAdmin } from './middleware/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { createMeRouter } from './routes/me.js';

export interface AppOptions {
  supabaseAdmin?: SupabaseClient;
  env?: Partial<Env>;
}

/**
 * Normaliza un origen para compararlo con el header `Origin` del navegador.
 * Elimina espacios y barras finales: el navegador nunca envía `Origin` con `/`,
 * por lo que un `CORS_ORIGIN` como `https://web.example.com/` nunca coincidiría.
 */
export function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

/**
 * Admite uno o varios orígenes separados por comas, tolerando espacios y
 * barras finales (p. ej. `https://a.example.com/, https://b.example.com`).
 */
export function parseAllowedOrigins(value: string): string[] {
  return value
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => origin.length > 0);
}

export function createApp(options: AppOptions = {}): Express {
  const defaultTestEnv: Env = {
    PORT: 10000,
    SUPABASE_URL: 'http://localhost:54321',
    SUPABASE_SERVICE_ROLE_KEY: 'mock-key',
    CORS_ORIGIN: 'http://localhost:5173',
    AUTH_EMAIL_DOMAIN: 'eval360.invalid',
  };

  const currentEnv: Env = options.env
    ? { ...defaultTestEnv, ...options.env }
    : process.env.NODE_ENV === 'test'
      ? defaultTestEnv
      : getEnv();

  const supabaseAdmin =
    options.supabaseAdmin ||
    createSupabaseAdmin(currentEnv.SUPABASE_URL, currentEnv.SUPABASE_SERVICE_ROLE_KEY);

  const app = express();

  // Seguridad básica de cabeceras HTTP
  app.use(helmet());

  // Configuración de CORS restringido (normaliza barras finales y admite varios orígenes)
  const allowedOrigins = parseAllowedOrigins(currentEnv.CORS_ORIGIN);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(normalizeOrigin(origin))) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
    })
  );

  app.use(express.json());

  // Rate limit para endpoints de la API (100 peticiones cada 15 min; omitido en tests)
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
  });
  app.use('/api', apiLimiter);

  // Health check
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  // Rutas de usuario autenticado
  app.use(
    '/api/me',
    createMeRouter({
      supabaseAdmin,
      authEmailDomain: currentEnv.AUTH_EMAIL_DOMAIN,
    })
  );

  // Endpoint protegido para verificación de rol admin (base para Fase 4)
  const requireUser = createRequireUser(supabaseAdmin);
  app.get('/api/admin/ping', requireUser, requireAdmin, (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', role: 'admin' });
  });

  // Rutas administrativas protegidas (importación, gestión de cuentas)
  app.use('/api/admin', requireUser, requireAdmin, createAdminRouter(supabaseAdmin));

  // Manejador global de errores (nunca expone stack traces)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction): void => {
    res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: err.message || 'Error interno del servidor',
      },
    });
  });

  return app;
}
