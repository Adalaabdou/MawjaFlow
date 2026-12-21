/**
 * The data of the analytics screens.
 *
 * The hook reads the catalogue, the sales of the period and the batches, and
 * hands them to the pure computations. Every screen shows the same numbers.
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useBusiness } from '@/features/business/BusinessProvider';
import { friendlyError } from '@/features/ui/errorMessage';
import { useSupabaseClient } from '@/lib/supabase';

import { toAnalyticsData, type AnalyticsData } from './data.ts';
import {
  fetchAnalyticsBatches,
  fetchAnalyticsCatalogue,
  fetchAnalyticsSales,
  type AnalyticsBatchRow,
  type AnalyticsRange,
  type AnalyticsSaleRow,
} from './queries.ts';

export interface AnalyticsState {
  loading: boolean;
  error: string | null;
  data: AnalyticsData | null;
  /** Reads the data again. */
  reload: () => void;
}

/**
 * Reads the data of the analytics.
 *
 * @param options The period of the sales, whether the batches are needed (the
 * dead stock needs them) and whether the sales are needed at all.
 */
export function useAnalytics(options: {
  range: AnalyticsRange;
  withBatches: boolean;
  withSales?: boolean;
}): AnalyticsState {
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();
  const { t } = useTranslation();

  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const businessId = currentBusiness?.id ?? null;
  const { from, to } = options.range;
  const { withBatches } = options;
  const { withSales = true } = options;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    // The three reads do not depend on each other: they are asked at the same
    // time.
    const [catalogue, sales, batches] = await Promise.all([
      fetchAnalyticsCatalogue(client, businessId),
      withSales
        ? fetchAnalyticsSales(client, businessId, { from, to })
        : Promise.resolve({ rows: [] as AnalyticsSaleRow[], error: null as string | null }),
      withBatches
        ? fetchAnalyticsBatches(client, businessId)
        : Promise.resolve({ rows: [] as AnalyticsBatchRow[], error: null as string | null }),
    ]);

    const failure = catalogue.error ?? sales.error ?? batches.error;

    if (failure) {
      setError(friendlyError(failure, t));
      setLoading(false);
      return;
    }

    setData(
      toAnalyticsData({ catalogue: catalogue.catalogue, sales: sales.rows, batches: batches.rows }),
    );
    setError(null);
    setLoading(false);
  }, [businessId, client, from, to, t, withBatches, withSales]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load, tick]);

  const reload = useCallback(() => {
    setTick((previous) => previous + 1);
  }, []);

  return { loading, error, data, reload };
}
