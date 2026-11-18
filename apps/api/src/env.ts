import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(10000),
  SUPABASE_URL: z.string().url('SUPABASE_URL debe ser una URL válida'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1, 'SUPABASE_SERVICE_ROLE_KEY es requerida'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  AUTH_EMAIL_DOMAIN: z.string().default('eval360.invalid'),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function validateEnv(rawEnv: Record<string, unknown> = process.env): Env {
  return envSchema.parse(rawEnv);
}

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = validateEnv();
  }
  return cachedEnv;
}
