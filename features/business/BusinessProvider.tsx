import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { slugify } from '@/lib/slug';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Business {
  id: string;
  name: string;
  slug: string | null;
  currency: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** Role of the signed in user inside a business. */
export type MemberRole = 'owner' | 'staff';

const CURRENT_BUSINESS_KEY = 'mawjaflow.currentBusiness';

interface BusinessContextValue {
  businesses: Business[];
  currentBusiness: Business | null;
  /** Role of the signed in user in `currentBusiness`, null when unknown. */
  currentRole: MemberRole | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createBusiness: (input: { name: string; slug?: string }) => Promise<{
    business: Business | null;
    error: string | null;
  }>;
  selectBusiness: (id: string) => Promise<void>;
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { client, user, loading: authLoading } = useAuth();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [currentBusiness, setCurrentBusiness] = useState<Business | null>(null);
  const [currentRole, setCurrentRole] = useState<MemberRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Reads the role of the signed in user in a business.
   * A failure is not fatal: the business still works, only the role stays unknown.
   */
  const loadRole = useCallback(
    async (businessId: string): Promise<MemberRole | null> => {
      if (!client || !user) {
        return null;
      }

      const { data, error: roleError } = await client
        .from('business_members')
        .select('role')
        .eq('business_id', businessId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (roleError) {
        return null;
      }

      return (data?.role as MemberRole | undefined) ?? null;
    },
    [client, user],
  );

  /**
   * Loads the businesses of the signed in user and applies them to the state.
   *
   * Row Level Security returns only the businesses the signed in user is a
   * member of, so no extra filter is needed here.
   */
  const load = useCallback(async () => {
    setLoading(true);

    if (!client || !user) {
      setBusinesses([]);
      setCurrentBusiness(null);
      setCurrentRole(null);
      setError(null);
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await client
      .from('businesses')
      .select('id, name, slug, currency, created_by, created_at, updated_at')
      .order('created_at', { ascending: true });

    if (queryError) {
      setError(queryError.message);
      setLoading(false);
      return;
    }

    const list = (data ?? []) as Business[];
    const storedId = await AsyncStorage.getItem(CURRENT_BUSINESS_KEY);
    const selected = list.find((business) => business.id === storedId) ?? list[0] ?? null;
    const role = selected ? await loadRole(selected.id) : null;

    setBusinesses(list);
    setCurrentBusiness(selected);
    setCurrentRole(role);
    setError(null);
    setLoading(false);

    if (selected) {
      await AsyncStorage.setItem(CURRENT_BUSINESS_KEY, selected.id);
    }
  }, [client, user, loadRole]);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    // The load is scheduled on the next tick so the effect body itself never
    // updates the state synchronously.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [authLoading, load]);

  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  const selectBusiness = useCallback(
    async (id: string) => {
      const selected = businesses.find((business) => business.id === id) ?? null;
      if (!selected) {
        return;
      }

      setCurrentBusiness(selected);
      setCurrentRole(null);
      await AsyncStorage.setItem(CURRENT_BUSINESS_KEY, selected.id);
      setCurrentRole(await loadRole(selected.id));
    },
    [businesses, loadRole],
  );

  const createBusiness = useCallback(
    async (input: { name: string; slug?: string }) => {
      if (!client || !user) {
        return { business: null, error: 'notConfigured' };
      }

      const name = input.name.trim();
      if (name.length === 0) {
        return { business: null, error: 'emptyName' };
      }

      const slug = input.slug?.trim() ? slugify(input.slug) : slugify(name);

      // The database sets `created_by` from the session, the client cannot choose it.
      const { data, error: insertError } = await client
        .from('businesses')
        .insert({ name, slug: slug.length > 1 ? slug : null })
        .select('id, name, slug, currency, created_by, created_at, updated_at')
        .single();

      if (insertError) {
        return { business: null, error: insertError.message };
      }

      const business = data as Business;

      // The creator becomes the owner of the new business.
      const { error: memberError } = await client
        .from('business_members')
        .insert({ business_id: business.id, user_id: user.id, role: 'owner' });

      if (memberError) {
        return { business: null, error: memberError.message };
      }

      setBusinesses((previous) => [...previous, business]);
      setCurrentBusiness(business);
      setCurrentRole('owner');
      await AsyncStorage.setItem(CURRENT_BUSINESS_KEY, business.id);

      return { business, error: null };
    },
    [client, user],
  );

  const value = useMemo<BusinessContextValue>(
    () => ({
      businesses,
      currentBusiness,
      currentRole,
      loading: loading || authLoading,
      error,
      refresh,
      createBusiness,
      selectBusiness,
    }),
    [
      businesses,
      currentBusiness,
      currentRole,
      loading,
      authLoading,
      error,
      refresh,
      createBusiness,
      selectBusiness,
    ],
  );

  return <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>;
}

export function useBusiness(): BusinessContextValue {
  const context = useContext(BusinessContext);

  if (!context) {
    throw new Error('useBusiness must be used inside a BusinessProvider');
  }

  return context;
}
