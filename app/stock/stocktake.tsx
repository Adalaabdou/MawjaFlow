import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBusiness } from '@/features/business/BusinessProvider';
import { TagError } from '@/features/nfc/tagErrors';
import { cancelScan, scanTag } from '@/features/nfc/tagSession';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import { fetchBatches, fetchTagCountsByBatch, recordMovement } from '@/features/stock/queries';
import { tagErrorKey } from '@/features/tags/errorKeys';
import { findTagByUid } from '@/features/tags/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { isRtlLanguage } from '@/i18n/languages';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** One sticker that was scanned during the stocktake. */
interface ScannedSticker {
  uid: string;
  batchId: string | null;
  variantId: string | null;
}

/** One line of the result: a batch, what was found and what was expected. */
interface StocktakeLine {
  batchId: string;
  variantId: string | null;
  lot: string | null;
  expiry: string | null;
  currentQty: number;
  found: number;
  expected: number;
  /** The quantity the user counted. */
  counted: string;
}

/** Quick stocktake: scan many stickers, then see the differences. */
export default function StocktakeScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { user } = useAuth();
  const { currentBusiness } = useBusiness();

  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [scanned, setScanned] = useState<ScannedSticker[]>([]);
  const [expected, setExpected] = useState<Record<string, number>>({});
  const [batches, setBatches] = useState<
    Record<
      string,
      { variant_id: string; lot_code: string | null; qty: number; expiry_date: string | null }
    >
  >({});
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [showMissing, setShowMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    // The catalogue and the stickers of the business are asked at the same
    // time: the screen waits for the two of them anyway.
    const [loaded, tagCounts] = await Promise.all([
      fetchCatalogue(client, businessId),
      fetchTagCountsByBatch(client, businessId),
    ]);

    setCatalogue(loaded.catalogue);
    setExpected(tagCounts.counts);

    // Without this the screen shows an empty list with no word: the user cannot
    // tell an empty business from a failed read.
    setError(friendlyError(loaded.error ?? tagCounts.error, t));

    const batchIds = Object.keys(tagCounts.counts);

    if (batchIds.length > 0) {
      const rows = await fetchBatches(client, businessId, batchIds);
      const map: Record<string, (typeof rows.rows)[number]> = {};

      for (const row of rows.rows) {
        map[row.id] = row;
      }

      setBatches(map);
    }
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
    (variantId: string | null): string => {
      if (!variantId) {
        return '—';
      }

      const variant = catalogue.variants.find((entry) => entry.id === variantId);

      if (!variant) {
        return '—';
      }

      return catalogue.products.find((entry) => entry.id === variant.product_id)?.name ?? '—';
    },
    [catalogue],
  );

  /** Scans one sticker and adds it to the list. */
  const onScan = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const read = await scanTag({ alertMessage: t('tag.scanAlert') });
      const found = await findTagByUid(client, read.uid);

      if (found.error) {
        setError(t('stock.errors.lookup'));
        setBusy(false);
        return;
      }

      setScanned((previous) => [
        ...previous,
        {
          uid: read.uid,
          batchId: found.tag?.batch_id ?? null,
          variantId: found.tag?.variant_id ?? null,
        },
      ]);
      setBusy(false);
    } catch (caught) {
      const code = caught instanceof TagError ? caught.code : 'unknown';

      setError(t(tagErrorKey(code)));
      setBusy(false);
    }
  }, [businessId, client, t]);

  /** The number of stickers that were scanned for a batch. */
  const foundOf = useCallback(
    (batchId: string): number => scanned.filter((sticker) => sticker.batchId === batchId).length,
    [scanned],
  );

  /** The batches that were scanned, and the ones that were not. */
  const lines = useMemo<{ found: StocktakeLine[]; missing: StocktakeLine[] }>(() => {
    const found: StocktakeLine[] = [];
    const missing: StocktakeLine[] = [];

    const batchIds = new Set<string>([
      ...Object.keys(expected),
      ...scanned.map((sticker) => sticker.batchId).filter((id): id is string => !!id),
    ]);

    for (const batchId of batchIds) {
      const batch = batches[batchId];
      const foundCount = foundOf(batchId);
      const expectedCount = expected[batchId] ?? 0;

      const line: StocktakeLine = {
        batchId,
        variantId: batch?.variant_id ?? null,
        lot: batch?.lot_code ?? null,
        expiry: batch?.expiry_date ?? null,
        currentQty: batch?.qty ?? 0,
        found: foundCount,
        expected: expectedCount,
        counted: counts[batchId] ?? String(batch?.qty ?? 0),
      };

      if (foundCount > 0) {
        found.push(line);
      } else {
        missing.push(line);
      }
    }

    found.sort((first, second) => second.found - first.found);
    missing.sort((first, second) => first.currentQty - second.currentQty);

    return { found, missing };
  }, [batches, counts, expected, foundOf, scanned]);

  /** Writes one count movement per batch whose count changed. */
  const onApply = useCallback(async () => {
    if (!client || !businessId || !user) {
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    let written = 0;

    for (const line of lines.found) {
      const batch = batches[line.batchId];

      if (!batch?.variant_id) {
        continue;
      }

      const counted = Number.parseFloat((counts[line.batchId] ?? '').replace(',', '.'));

      if (!Number.isFinite(counted) || counted < 0 || counted === batch.qty) {
        continue;
      }

      const movement = await recordMovement(client, {
        businessId,
        userId: user.id,
        variantId: batch.variant_id,
        batchId: line.batchId,
        type: 'count',
        qty: counted,
        note: 'stocktake',
      });

      if (movement.error) {
        setError(t('stock.errors.save'));
        setBusy(false);
        return;
      }

      written += 1;
    }

    setNotice(t('stocktake.applied', { count: written }));
    await load();
    setBusy(false);
  }, [batches, businessId, client, counts, lines.found, load, t, user]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('stocktake.title')}</Text>
        <Text style={styles.hint}>{t('stocktake.hint')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('stocktake.scanned', { count: scanned.length })}</Text>
          <Text style={styles.cardBody}>
            {t('stocktake.expected', { count: Object.keys(expected).length })}
          </Text>
        </View>

        {busy ? (
          <PrimaryButton
            title={t('stock.cancelScan')}
            onPress={() => void cancelScan()}
            variant="secondary"
          />
        ) : (
          <PrimaryButton title={t('stocktake.scanButton')} onPress={() => void onScan()} />
        )}

        {scanned.length > 0 ? (
          <PrimaryButton
            title={t('stocktake.restart')}
            onPress={() => {
              setScanned([]);
              setCounts({});
              setNotice(null);
            }}
            variant="secondary"
          />
        ) : null}

        {lines.found.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('stocktake.foundTitle')}</Text>

            {lines.found.map((line) => (
              <View key={line.batchId} style={styles.card}>
                <Text style={styles.cardTitle}>{productNameOf(line.variantId)}</Text>
                {line.lot ? (
                  <Text style={styles.cardBody}>
                    {t('stock.lot')}: {line.lot}
                  </Text>
                ) : null}
                <Text style={styles.cardBody}>
                  {t('stocktake.found')}: {line.found} / {line.expected}
                </Text>
                {line.found !== line.expected ? (
                  <Text style={styles.warning}>{t('stocktake.difference')}</Text>
                ) : null}

                <TextField
                  label={t('stocktake.counted')}
                  value={counts[line.batchId] ?? String(line.currentQty)}
                  onChangeText={(value) =>
                    setCounts((previous) => ({ ...previous, [line.batchId]: value }))
                  }
                  keyboardType="numbers-and-punctuation"
                  hint={t('stocktake.countedHint')}
                />
              </View>
            ))}

            <PrimaryButton
              title={t('stocktake.apply')}
              onPress={() => void onApply()}
              loading={busy}
            />
          </View>
        ) : null}

        {lines.missing.length > 0 ? (
          <View style={styles.section}>
            <Pressable
              onPress={() => setShowMissing((previous) => !previous)}
              accessibilityRole="button"
              accessibilityLabel={t('stocktake.missingTitle', { count: lines.missing.length })}
              accessibilityState={{ expanded: showMissing }}
            >
              <Text style={styles.sectionTitle}>
                {showMissing ? '▾' : isRtlLanguage(i18n.language) ? '◂' : '▸'}{' '}
                {t('stocktake.missingTitle', { count: lines.missing.length })}
              </Text>
            </Pressable>

            {showMissing
              ? lines.missing.map((line) => (
                  <View key={line.batchId} style={styles.card}>
                    <Text style={styles.cardTitle}>{productNameOf(line.variantId)}</Text>
                    {line.lot ? (
                      <Text style={styles.cardBody}>
                        {t('stock.lot')}: {line.lot}
                      </Text>
                    ) : null}
                    <Text style={styles.cardBody}>
                      {t('stock.currentQty')}: {line.currentQty} · {t('stocktake.expected')}{' '}
                      {line.expected}
                    </Text>
                  </View>
                ))
              : null}
          </View>
        ) : null}

        <PrimaryButton
          title={t('stock.openOperations')}
          onPress={() => router.push('/stock/index')}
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
