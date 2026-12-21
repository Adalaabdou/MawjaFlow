import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import { fetchExpiringBatches, type ExpiringBatchRow } from '@/features/stock/queries';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** The batches that expire: the expired ones first, then the ones that expire soon. */
export default function ExpiryScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [rows, setRows] = useState<ExpiringBatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const loaded = await fetchCatalogue(client, businessId);
    const batches = await fetchExpiringBatches(client, businessId);

    setCatalogue(loaded.catalogue);
    setRows(batches.rows);
    setError(batches.error);
    setLoading(false);
  }, [client, businessId]);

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

  const expired = useMemo(() => rows.filter((row) => row.status === 'expired'), [rows]);
  const expiring = useMemo(() => rows.filter((row) => row.status === 'expiring_soon'), [rows]);

  const renderBatch = (row: ExpiringBatchRow) => (
    <View key={row.batch_id} style={styles.card}>
      <Text style={styles.cardTitle}>{productNameOf(row.variant_id)}</Text>
      {row.lot_code ? (
        <Text style={styles.cardBody}>
          {t('stock.lot')}: {row.lot_code}
        </Text>
      ) : null}
      <Text style={styles.cardBody}>
        {t('stock.expiry')}: {row.expiry_date}
      </Text>
      <Text style={styles.cardBody}>
        {t('stock.currentQty')}: {row.qty}
      </Text>
      <Text style={row.status === 'expired' ? styles.danger : styles.warning}>
        {row.status === 'expired'
          ? t('expiry.expired', { days: Math.abs(row.days_left) })
          : t('expiry.inDays', { days: row.days_left })}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('expiry.title')}</Text>
        <Text style={styles.hint}>{t('expiry.hint')}</Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

        {!loading && rows.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardBody}>{t('expiry.empty')}</Text>
          </View>
        ) : null}

        {expired.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {t('expiry.expiredTitle', { count: expired.length })}
            </Text>
            {expired.map(renderBatch)}
          </View>
        ) : null}

        {expiring.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {t('expiry.soonTitle', { count: expiring.length })}
            </Text>
            {expiring.map(renderBatch)}
          </View>
        ) : null}

        <PrimaryButton
          title={t('expiry.openReorder')}
          onPress={() => router.push('/stock/reorder')}
          variant="secondary"
        />
      </ScrollView>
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
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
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
  warning: {
    color: colors.warning,
    fontSize: 13,
    fontWeight: '600',
  },
  danger: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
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
