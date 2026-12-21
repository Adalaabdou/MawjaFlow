/**
 * The Supabase client of the Edge Function.
 *
 * The client uses the token of the signed in user, never the service role
 * key: the Row Level Security of the database decides what the function may
 * read and write, exactly like for the app.
 */
import { createClient } from '@supabase/supabase-js';

import { getRequiredEnv } from './env.ts';

export function createUserClient(accessToken: string) {
  return createClient(getRequiredEnv('SUPABASE_URL'), getRequiredEnv('SUPABASE_ANON_KEY'), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
