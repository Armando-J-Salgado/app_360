import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from './env.js';

let cachedClient: SupabaseClient | null = null;

export function createSupabaseAdmin(supabaseUrl?: string, serviceRoleKey?: string): SupabaseClient {
  const url = supabaseUrl || getEnv().SUPABASE_URL;
  const key = serviceRoleKey || getEnv().SUPABASE_SERVICE_ROLE_KEY;

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createSupabaseAdmin();
  }
  return cachedClient;
}
