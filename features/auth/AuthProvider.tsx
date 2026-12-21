import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';

import { getSupabaseClient } from '@/lib/supabase';

/** Error codes the screens translate with the i18n resources. */
export type AuthErrorCode =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'emailTaken'
  | 'tooManyAttempts'
  | 'weakPassword'
  | 'unknown'
  | 'notConfigured';

interface AuthContextValue {
  client: SupabaseClient | null;
  session: Session | null;
  user: User | null;
  loading: boolean;
  /** Set when the app is not configured (missing .env). */
  configError: string | null;
  signIn: (email: string, password: string) => Promise<AuthErrorCode | null>;
  signUp: (
    email: string,
    password: string,
  ) => Promise<{ error: AuthErrorCode | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Maps the Supabase error messages to the codes used by the translations. */
function mapAuthError(message: string): AuthErrorCode {
  const text = message.toLowerCase();

  if (text.includes('invalid login credentials')) {
    return 'invalidCredentials';
  }
  if (text.includes('email not confirmed')) {
    return 'emailNotConfirmed';
  }
  if (text.includes('already registered') || text.includes('already been registered')) {
    return 'emailTaken';
  }
  if (text.includes('rate limit') || text.includes('too many')) {
    return 'tooManyAttempts';
  }
  if (text.includes('password should be') || text.includes('at least')) {
    return 'weakPassword';
  }
  return 'unknown';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // The client is built once. A missing `.env` is a configuration problem and not
  // a crash: the screens show a hint instead of the app failing to start.
  const { client, configError } = useMemo<{
    client: SupabaseClient | null;
    configError: string | null;
  }>(() => {
    try {
      return { client: getSupabaseClient(), configError: null };
    } catch (error) {
      return {
        client: null,
        configError: error instanceof Error ? error.message : String(error),
      };
    }
  }, []);

  const [session, setSession] = useState<Session | null>(null);
  const [sessionResolved, setSessionResolved] = useState(false);

  useEffect(() => {
    if (!client) {
      return;
    }

    // The session is read asynchronously, every state update happens in the
    // promise callback and never synchronously in the effect body.
    void client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionResolved(true);
    });

    const { data: subscription } = client.auth.onAuthStateChange((_event, nextSession) => {
      // Only state updates here, Supabase forbids other calls inside this callback.
      setSession(nextSession);
      setSessionResolved(true);
    });

    return () => {
      subscription.subscription.unsubscribe();
    };
  }, [client]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!client) {
        return 'notConfigured' as AuthErrorCode;
      }

      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
      return error ? mapAuthError(error.message) : null;
    },
    [client],
  );

  const signUp = useCallback(
    async (email: string, password: string) => {
      if (!client) {
        return { error: 'notConfigured' as AuthErrorCode, needsConfirmation: false };
      }

      const { data, error } = await client.auth.signUp({ email: email.trim(), password });

      if (error) {
        return { error: mapAuthError(error.message), needsConfirmation: false };
      }

      // When email confirmation is on, there is no session yet.
      return { error: null, needsConfirmation: data.session === null };
    },
    [client],
  );

  const signOut = useCallback(async () => {
    if (!client) {
      return;
    }
    await client.auth.signOut();
  }, [client]);

  // Without a client there is nothing to wait for: the app shows the setup hint.
  const loading = client !== null && !sessionResolved;

  const value = useMemo<AuthContextValue>(
    () => ({
      client,
      session,
      user: session?.user ?? null,
      loading,
      configError,
      signIn,
      signUp,
      signOut,
    }),
    [client, session, loading, configError, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }

  return context;
}
