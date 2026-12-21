/**
 * The data of the analytics screens.
 *
 * The hook reads the catalogue, the sales of the period and the batches, and
 * hands them to the pure computations. Every screen shows the same numbers.
 */
import { useCallback, useEffect, useState } from 'react';

import { useBusiness } from '@/features/business/BusinessProvider';
import { useSupabaseClient } from '@/lib/supabase';

import { toAnalyticsData, type AnalyticsData } from './data.ts';
import {
  fetchAnalyticsBatches,
  fetchAnalyticsCatalogue,
  fetchAnalyticsSales,
  type AnalyticsRange,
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

    const catalogue = await fetchAnalyticsCatalogue(client, businessId);

    if (catalogue.error) {
      setError(catalogue.error);
      setLoading(false);
      return;
    }

    const sales = withSales
      ? await fetchAnalyticsSales(client, businessId, { from, to })
      : { rows: [], error: null };

    if (sales.error) {
      setError(sales.error);
      setLoading(false);
      return;
    }

    const batches = withBatches
      ? await fetchAnalyticsBatches(client, businessId)
      : { rows: [], error: null };

    if (batches.error) {
      setError(batches.error);
      setLoading(false);
      return;
    }

    setData(
      toAnalyticsData({ catalogue: catalogue.catalogue, sales: sales.rows, batches: batches.rows }),
    );
    setError(null);
    setLoading(false);
  }, [businessId, client, from, to, withBatches, withSales]);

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
