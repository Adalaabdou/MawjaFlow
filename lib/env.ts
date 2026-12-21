import Constants from 'expo-constants';

/**
 * Runtime configuration.
 *
 * Values come from `EXPO_PUBLIC_*` variables (see `.env.example`) and fall back to
 * `expo.extra` in app.json. Everything here is public by definition: the Supabase
 * anon key is protected by Row Level Security, not by secrecy.
 */

// Read as static member expressions: that is the only form Expo inlines into the bundle.
const rawValues: Record<string, string> = {
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  EXPO_PUBLIC_APP_URL: process.env.EXPO_PUBLIC_APP_URL ?? '',
};

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

function pick(key: string, value: string): string {
  if (value.trim().length > 0) {
    return value.trim();
  }
  const fromExtra = extra[key];
  return typeof fromExtra === 'string' ? fromExtra.trim() : '';
}

export const env = {
  supabaseUrl: pick('EXPO_PUBLIC_SUPABASE_URL', rawValues.EXPO_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: pick('EXPO_PUBLIC_SUPABASE_ANON_KEY', rawValues.EXPO_PUBLIC_SUPABASE_ANON_KEY),
  /** Public base URL used for the short payload written on a sticker. */
  appUrl: pick('EXPO_PUBLIC_APP_URL', rawValues.EXPO_PUBLIC_APP_URL) || 'https://mawjaflow.app',
};

export const REQUIRED_ENV_KEYS = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
] as const;

/** Environment keys that still need a value. */
export function getMissingEnvKeys(): string[] {
  return REQUIRED_ENV_KEYS.filter((key) => rawValues[key].trim().length === 0);
}

export function isSupabaseConfigured(): boolean {
  return getMissingEnvKeys().length === 0;
}
