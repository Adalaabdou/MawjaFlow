import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import {
  fetchStockSummary,
  setLowStockThreshold,
  type VariantStockRow,
} from '@/features/stock/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** The low-stock threshold of every variant of the business. */
export default function ThresholdsScreen() {
  const { t } = useTranslation();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [rows, setRows] = useState<VariantStockRow[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    setValues(
      Object.fromEntries(
        summary.rows.map((row) => [
          row.variant_id,
          row.low_stock_threshold === null ? '' : String(row.low_stock_threshold),
        ]),
      ),
    );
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

  /** Saves the threshold of one variant. */
  const onSave = useCallback(
    async (row: VariantStockRow) => {
      if (!client) {
        return;
      }

      const raw = (values[row.variant_id] ?? '').trim();

      if (raw !== '') {
        const parsed = Number.parseFloat(raw.replace(',', '.'));

        if (!Number.isFinite(parsed) || parsed < 0) {
          setError(t('thresholds.invalid'));
          return;
        }
      }

      setBusy(true);
      setError(null);
      setNotice(null);

      const saved = await setLowStockThreshold(
        client,
        row.variant_id,
        raw === '' ? null : Number.parseFloat(raw.replace(',', '.')),
      );

      if (saved.error) {
        setError(t('thresholds.saveError'));
        setBusy(false);
        return;
      }

      setNotice(t('thresholds.saved'));
      setBusy(false);
      await load();
    },
    [client, load, t, values],
  );

  /** One card of a variant: its threshold, and the field to change it. */
  const renderRow = useCallback(
    ({ item: row }: { item: VariantStockRow }) => (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{productNameOf(row.variant_id)}</Text>
        <Text style={styles.cardBody}>{variantLabel(row.variant_id)}</Text>
        <Text style={styles.cardBody}>
          {t('thresholds.stock')}: {row.stock_qty}
        </Text>

        <TextField
          label={t('thresholds.label')}
          value={values[row.variant_id] ?? ''}
          onChangeText={(value) =>
            setValues((previous) => ({ ...previous, [row.variant_id]: value }))
          }
          keyboardType="numbers-and-punctuation"
          hint={t('thresholds.hint2')}
        />

        <PrimaryButton
          title={t('thresholds.save')}
          onPress={() => void onSave(row)}
          loading={busy}
        />
      </View>
    ),
    [busy, onSave, productNameOf, t, values, variantLabel],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* The list is a FlatList: a shop with hundreds of variants does not
          mount every card, and every input, at once. */}
      <FlatList
        data={rows}
        keyExtractor={(row) => row.variant_id}
        renderItem={renderRow}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <Text style={styles.title}>{t('thresholds.title')}</Text>
            <Text style={styles.hint}>{t('thresholds.hint')}</Text>

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

            {!loading && rows.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardBody}>{t('thresholds.empty')}</Text>
              </View>
            ) : null}
          </>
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
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  notice: {
    color: colors.success,
    fontSize: 13,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
