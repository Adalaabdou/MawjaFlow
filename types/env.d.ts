/**
 * Expo inlines `EXPO_PUBLIC_*` variables at build time, but only when they are read as
 * static member expressions (process.env.EXPO_PUBLIC_X). This declaration keeps
 * `tsc --noEmit` happy for the keys the app actually uses.
 */
declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_SUPABASE_URL?: string;
    EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
    EXPO_PUBLIC_APP_URL?: string;
  }
}
