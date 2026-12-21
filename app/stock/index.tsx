import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBusiness } from '@/features/business/BusinessProvider';
import { TagError } from '@/features/nfc/tagErrors';
import { cancelScan, scanTag } from '@/features/nfc/tagSession';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import {
  stockHintKey,
  stockOperationKey,
  stockQuantityErrorKey,
  stockQuantityHintKey,
} from '@/features/stock/errorKeys';
import { checkMovement, MOVEMENT_TYPES } from '@/features/stock/movements';
import { checkStock } from '@/features/stock/math';
import {
  fetchStockSummary,
  recordMovement,
  type MovementType,
  type VariantStockRow,
} from '@/features/stock/queries';
import { tagErrorKey } from '@/features/tags/errorKeys';
import { findBatch, findTagByUid, type TagRow } from '@/features/tags/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** What the app knows about the batch of the scanned sticker. */
interface BatchInfo {
  lot: string | null;
  expiry: string | null;
  qty: number | null;
}

/** The four operations, one screen. */
export default function StockScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { user } = useAuth();
  const { currentBusiness } = useBusiness();

  const [operation, setOperation] = useState<MovementType>('receive');
  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [stock, setStock] = useState<VariantStockRow[]>([]);
  const [tag, setTag] = useState<TagRow | null>(null);
  const [batch, setBatch] = useState<BatchInfo | null>(null);
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    // The catalogue and the summary are asked at the same time: the screen
    // waits for the two of them anyway.
    const [loaded, summary] = await Promise.all([
      fetchCatalogue(client, businessId),
      fetchStockSummary(client, businessId),
    ]);

    setCatalogue(loaded.catalogue);
    setStock(summary.rows);

    // Without this the screen would show an empty list with no word: the user
    // cannot tell an empty stock from a failed read.
    setError(friendlyError(summary.error ?? loaded.error, t));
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

  /** The label of a variant: size, colour, then the SKU. */
  const variantLabel = useCallback(
    (variantId: string | null): string => {
      if (!variantId) {
        return '—';
      }

      const variant = catalogue.variants.find((entry) => entry.id === variantId);

      if (!variant) {
        return '—';
      }

      return [variant.size, variant.colour, variant.sku].filter((part) => !!part).join(' · ');
    },
    [catalogue],
  );

  /** Reads the sticker and finds the batch it stands for. */
  const onScan = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const read = await scanTag({ alertMessage: t('tag.scanAlert') });
      const found = await findTagByUid(client, read.uid);

      if (found.error) {
        setError(t('stock.errors.lookup'));
        setBusy(false);
        return;
      }

      if (!found.tag?.variant_id || !found.tag.batch_id) {
        setError(t('stock.errors.unknownTag'));
        setTag(found.tag);
        setBusy(false);
        return;
      }

      const info = await findBatch(client, businessId, found.tag.batch_id);

      setTag(found.tag);
      setBatch({ lot: info.lot, expiry: info.expiry, qty: info.qty });
      setQty('');
      setBusy(false);
    } catch (caught) {
      const code = caught instanceof TagError ? caught.code : 'unknown';

      setError(t(tagErrorKey(code)));
      setBusy(false);
    }
  }, [businessId, client, t]);

  /** Writes the movement. */
  const onSave = useCallback(async () => {
    if (!client || !businessId || !user || !tag?.variant_id || !tag.batch_id) {
      return;
    }

    const check = checkMovement(operation, qty);

    if (!check.ok || check.qty === null) {
      setError(t(stockQuantityErrorKey(check.error ?? 'not_a_number')));
      return;
    }

    // The stock of the batch is checked before the request: the database
    // refuses a sale that would empty the batch below zero, but the user
    // deserves the message without the round trip.
    const currentQty = batch?.qty;

    if (currentQty !== null && currentQty !== undefined) {
      const stock = checkStock(currentQty, operation, check.qty);

      if (!stock.ok) {
        setError(t('stock.errors.negative'));
        return;
      }
    }

    setBusy(true);
    setError(null);

    const movement = await recordMovement(client, {
      businessId,
      userId: user.id,
      variantId: tag.variant_id,
      batchId: tag.batch_id,
      type: operation,
      qty: check.qty,
      note: note.trim() === '' ? null : note.trim(),
    });

    if (movement.error) {
      // The trigger of the database refuses a sale that would empty the batch
      // below zero.
      setError(t(movement.code === '23514' ? 'stock.errors.negative' : 'stock.errors.save'));
      setBusy(false);
      return;
    }

    const info = await findBatch(client, businessId, tag.batch_id);

    setBatch({ lot: info.lot, expiry: info.expiry, qty: info.qty });
    setQty('');
    setNote('');
    setNotice(t('stock.saved'));
    setBusy(false);
    await load();
  }, [batch, businessId, client, load, note, operation, qty, tag, t, user]);

  const stockLine = tag?.variant_id
    ? stock.find((entry) => entry.variant_id === tag.variant_id)
    : undefined;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('stock.title')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('stock.menuTitle')}</Text>

          <View style={styles.operations}>
            {MOVEMENT_TYPES.map((type) => (
              <Pressable
                key={type}
                onPress={() => {
                  setOperation(type);
                  setNotice(null);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: operation === type }}
                style={[styles.operation, operation === type && styles.operationActive]}
              >
                <Text
                  style={[styles.operationTitle, operation === type && styles.operationTitleActive]}
                >
                  {t(stockOperationKey(type))}
                </Text>
                <Text style={styles.operationHint}>{t(stockHintKey(type))}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('stock.scanTitle')}</Text>
          <Text style={styles.hint}>{t('stock.scanHint')}</Text>

          {busy ? (
            <PrimaryButton
              title={t('stock.cancelScan')}
              onPress={() => void cancelScan()}
              variant="secondary"
            />
          ) : (
            <PrimaryButton title={t('stock.scanButton')} onPress={() => void onScan()} />
          )}

          {tag?.variant_id && tag.batch_id ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{productNameOf(tag.variant_id)}</Text>
              <Text style={styles.cardBody}>
                {t('stock.variant')}: {variantLabel(tag.variant_id)}
              </Text>
              {batch?.lot ? (
                <Text style={styles.cardBody}>
                  {t('stock.lot')}: {batch.lot}
                </Text>
              ) : null}
              {batch?.expiry ? (
                <Text style={styles.cardBody}>
                  {t('stock.expiry')}: {batch.expiry}
                </Text>
              ) : null}
              <Text style={styles.cardBody}>
                {t('stock.currentQty')}: {batch?.qty ?? '—'}
              </Text>
              {stockLine?.low_stock_threshold !== null &&
              stockLine?.low_stock_threshold !== undefined ? (
                <Text style={styles.cardBody}>
                  {t('stock.threshold')}: {stockLine.low_stock_threshold}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        {tag?.variant_id && tag.batch_id ? (
          <View style={styles.section}>
            <TextField
              label={t('stock.quantity')}
              value={qty}
              onChangeText={setQty}
              keyboardType="numbers-and-punctuation"
              hint={t(stockQuantityHintKey(operation))}
            />

            <TextField
              label={t('stock.note')}
              value={note}
              onChangeText={setNote}
              hint={t('stock.noteHint')}
            />

            <PrimaryButton
              title={t('stock.save')}
              onPress={() => void onSave()}
              loading={busy}
              disabled={!checkMovement(operation, qty).ok}
            />

            <PrimaryButton
              title={t('stock.another')}
              onPress={() => {
                setTag(null);
                setBatch(null);
                setQty('');
                setNote('');
                setNotice(null);
              }}
              variant="secondary"
            />
          </View>
        ) : null}

        <PrimaryButton
          title={t('stock.openStocktake')}
          onPress={() => router.push('/stock/stocktake')}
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
  operations: {
    gap: spacing.sm,
  },
  operation: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 2,
  },
  operationActive: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  operationTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  operationTitleActive: {
    color: colors.primary,
  },
  operationHint: {
    color: colors.textMuted,
    fontSize: 13,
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
