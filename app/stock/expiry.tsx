import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import { expiryStatus, partitionExpiring } from '@/features/stock/expiry';
import { fetchExpiringBatches, type ExpiringBatchRow } from '@/features/stock/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { todayUtc } from '@/lib/dates';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** One group of batches: the expired ones, or the ones that expire soon. */
interface ExpirySection {
  title: string;
  data: ExpiringBatchRow[];
}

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

    // The catalogue and the batches are asked at the same time: the screen
    // waits for the two of them anyway.
    const [loaded, batches] = await Promise.all([
      fetchCatalogue(client, businessId),
      fetchExpiringBatches(client, businessId),
    ]);

    setCatalogue(loaded.catalogue);
    setRows(batches.rows);
    setError(friendlyError(batches.error, t));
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

  // The rule of the expiry is computed by the app, so the screen and the
  // database always tell the same story.
  const today = todayUtc();

  const groups = useMemo(() => partitionExpiring(rows, today), [rows, today]);

  /** The two groups of the screen: a group without a batch does not show. */
  const sections = useMemo<ExpirySection[]>(() => {
    const list: ExpirySection[] = [];

    if (groups.expired.length > 0) {
      list.push({
        title: t('expiry.expiredTitle', { count: groups.expired.length }),
        data: groups.expired,
      });
    }

    if (groups.expiringSoon.length > 0) {
      list.push({
        title: t('expiry.soonTitle', { count: groups.expiringSoon.length }),
        data: groups.expiringSoon,
      });
    }

    return list;
  }, [groups, t]);

  /** One batch: the card of a group. */
  const renderBatch = useCallback(
    ({ item: row }: { item: ExpiringBatchRow }) => {
      const state = expiryStatus(row.expiry_date, today);

      return (
        <View style={styles.card}>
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
          <Text style={state.status === 'expired' ? styles.danger : styles.warning}>
            {state.status === 'expired'
              ? t('expiry.expired', { days: Math.abs(state.daysLeft) })
              : t('expiry.inDays', { days: state.daysLeft })}
          </Text>
        </View>
      );
    },
    [productNameOf, t, today],
  );

  /** The title of a group, with the number of batches it holds. */
  const renderSectionHeader = useCallback(
    ({ section }: { section: ExpirySection }) => (
      <Text style={styles.sectionTitle}>{section.title}</Text>
    ),
    [],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* The list is a SectionList: the two groups of batches are the two
          sections, and a shop with hundreds of batches does not mount every
          card at once. */}
      <SectionList<ExpiringBatchRow, ExpirySection>
        sections={sections}
        keyExtractor={(row) => row.batch_id}
        renderItem={renderBatch}
        renderSectionHeader={renderSectionHeader}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>{t('expiry.title')}</Text>
            <Text style={styles.hint}>{t('expiry.hint')}</Text>

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

            {!loading && rows.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardBody}>{t('expiry.empty')}</Text>
              </View>
            ) : null}
          </>
        }
        ListFooterComponent={
          <PrimaryButton
            title={t('expiry.openReorder')}
            onPress={() => router.push('/stock/reorder')}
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
