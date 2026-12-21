import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useMemo } from 'react';
import 'react-native-url-polyfill/auto';

import { env, getMissingEnvKeys } from './env';

let client: SupabaseClient | null = null;

/**
 * Lazily creates the Supabase client.
 *
 * Creating it lazily keeps a missing `.env` from crashing the app at import time:
 * screens can show a setup hint instead. The anon key is public on purpose, the
 * tenant isolation is enforced by Row Level Security on the Postgres side.
 */
export function getSupabaseClient(): SupabaseClient {
  const missing = getMissingEnvKeys();
  if (missing.length > 0) {
    throw new Error(
      `Missing environment variables: ${missing.join(', ')}. Copy .env.example to .env and fill them in.`,
    );
  }

  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }

  return client;
}

/**
 * The client for the screens.
 *
 * It returns null when the app is not configured, so a screen can show a hint
 * instead of crashing.
 */
export function useSupabaseClient(): SupabaseClient | null {
  return useMemo(() => {
    try {
      return getSupabaseClient();
    } catch {
      return null;
    }
  }, []);
}
