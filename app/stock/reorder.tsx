import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import { fetchStockSummary, type VariantStockRow } from '@/features/stock/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** The variants that have to be ordered again, the most urgent first. */
export default function ReorderScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [rows, setRows] = useState<VariantStockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    // The catalogue and the summary are asked at the same time: the screen
    // waits for the two of them anyway.
    const [loaded, summary] = await Promise.all([
      fetchCatalogue(client, businessId),
      fetchStockSummary(client, businessId),
    ]);

    setCatalogue(loaded.catalogue);
    setRows(summary.rows);
    setError(friendlyError(summary.error, t));
    setLoading(false);
  }, [client, businessId, t]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  /** The name of the product of a variant. */
  const productNameOf = useCallback(
    (variantId: string): string => {
      const variant = catalogue.variants.find((entry) => entry.id === variantId);

      if (!variant) {
        return '—';
      }

      return catalogue.products.find((entry) => entry.id === variant.product_id)?.name ?? '—';
    },
    [catalogue],
  );

  /** The label of a variant: size, colour, then the SKU. */
  const variantLabel = useCallback(
    (variantId: string): string => {
      const variant = catalogue.variants.find((entry) => entry.id === variantId);

      if (!variant) {
        return '—';
      }

      return [variant.size, variant.colour, variant.sku].filter((part) => !!part).join(' · ');
    },
    [catalogue],
  );

  // The most urgent first: the variant that runs out the soonest.
  const suggestions = useMemo(
    () =>
      rows
        .filter((row) => row.needs_reorder)
        .sort((first, second) => {
          const firstCover = first.days_of_cover ?? Number.POSITIVE_INFINITY;
          const secondCover = second.days_of_cover ?? Number.POSITIVE_INFINITY;

          return firstCover - secondCover;
        }),
    [rows],
  );

  /** One card of a variant that has to be ordered again. */
  const renderRow = useCallback(
    ({ item: row }: { item: VariantStockRow }) => (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{productNameOf(row.variant_id)}</Text>
        <Text style={styles.cardBody}>{variantLabel(row.variant_id)}</Text>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('reorder.stock')}</Text>
          <Text style={styles.rowValue}>{row.stock_qty}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('reorder.speed')}</Text>
          <Text style={styles.rowValue}>
            {row.avg_daily_sales.toFixed(2)} {t('reorder.perDay')}
          </Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('reorder.cover')}</Text>
          <Text style={styles.rowValue}>
            {row.days_of_cover === null
              ? t('reorder.noSales')
              : `${row.days_of_cover.toFixed(0)} ${t('reorder.days')}`}
          </Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('reorder.suggested')}</Text>
          <Text style={[styles.rowValue, styles.rowValueStrong]}>{row.suggested_qty}</Text>
        </View>
      </View>
    ),
    [productNameOf, t, variantLabel],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* The list is a FlatList: a shop with hundreds of variants does not
          mount every card at once. */}
      <FlatList
        data={suggestions}
        keyExtractor={(row) => row.variant_id}
        renderItem={renderRow}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>{t('reorder.title')}</Text>
            <Text style={styles.hint}>{t('reorder.hint')}</Text>

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}

            {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

            {!loading && suggestions.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardBody}>{t('reorder.empty')}</Text>
              </View>
            ) : null}
          </>
        }
        ListFooterComponent={
          <PrimaryButton
            title={t('reorder.openThresholds')}
            onPress={() => router.push('/stock/thresholds')}
            variant="secondary"
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  cardBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rowLabel: {
    color: colors.textMuted,
    fontSize: 13,
  },
  rowValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'end',
  },
  rowValueStrong: {
    color: colors.primary,
    fontSize: 16,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
