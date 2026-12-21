import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import {
  deleteProduct,
  deleteVariants,
  fetchProductWithVariants,
  saveVariants,
  setArchived,
  updateProduct,
  type ProductRow,
} from '@/features/products/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

interface VariantDraft {
  id?: string;
  sku: string;
  size: string;
  colour: string;
  price: string;
  cost: string;
  barcode: string;
}

function toDraft(variant: {
  id?: string;
  sku: string | null;
  size: string | null;
  colour: string | null;
  price: number | null;
  cost: number | null;
  barcode: string | null;
}): VariantDraft {
  return {
    id: variant.id,
    sku: variant.sku ?? '',
    size: variant.size ?? '',
    colour: variant.colour ?? '',
    price: variant.price === null ? '' : String(variant.price),
    cost: variant.cost === null ? '' : String(variant.cost),
    barcode: variant.barcode ?? '',
  };
}

function toNumber(value: string): number | null {
  const parsed = Number.parseFloat(value.replace(',', '.'));

  return Number.isFinite(parsed) ? parsed : null;
}

/** The product, its variants, and the actions on it. */
export default function ProductDetailScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();
  const { id } = useLocalSearchParams<{ id: string }>();

  const productId = typeof id === 'string' ? id : '';
  const businessId = currentBusiness?.id ?? null;

  const [product, setProduct] = useState<ProductRow | null>(null);
  const [drafts, setDrafts] = useState<VariantDraft[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    if (!client || !businessId || productId === '') {
      setLoading(false);
      return;
    }

    setLoading(true);

    // Only the product of the screen is read: the whole catalogue of the
    // business is not needed to show one product.
    const {
      product: found,
      variants,
      error: loadError,
    } = await fetchProductWithVariants(client, businessId, productId);

    setProduct(found);
    setDrafts(variants.map(toDraft));
    setError(friendlyError(loadError, t));
    setLoading(false);
  }, [client, businessId, productId, t]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  const updateProductField = (values: Partial<ProductRow>) => {
    setProduct((previous) => (previous ? { ...previous, ...values } : previous));
    setSaved(false);
  };

  const updateVariant = (index: number, values: Partial<VariantDraft>) => {
    setDrafts((previous) =>
      previous.map((draft, position) => (position === index ? { ...draft, ...values } : draft)),
    );
    setSaved(false);
  };

  const addVariant = () => {
    setDrafts((previous) => [
      ...previous,
      { sku: '', size: '', colour: '', price: '', cost: '', barcode: '' },
    ]);
  };

  const removeVariant = (index: number) => {
    setDrafts((previous) => {
      const removed = previous[index];

      if (removed?.id) {
        setRemovedIds((ids) => [...ids, removed.id as string]);
      }

      return previous.filter((_draft, position) => position !== index);
    });
    setSaved(false);
  };

  const onSave = async () => {
    if (!client || !businessId || !product) {
      return;
    }

    setBusy(true);
    setError(null);

    const result = await updateProduct(client, product.id, {
      name: product.name,
      category: product.category,
      description: product.description,
      imageUrl: product.image_url,
    });

    if (result.error) {
      setError(friendlyError(result.error, t));
      setBusy(false);
      return;
    }

    const variantResult = await saveVariants(
      client,
      businessId,
      product.id,
      drafts.map((draft) => ({
        id: draft.id,
        sku: draft.sku.trim() === '' ? null : draft.sku.trim(),
        size: draft.size.trim() === '' ? null : draft.size.trim(),
        colour: draft.colour.trim() === '' ? null : draft.colour.trim(),
        price: toNumber(draft.price),
        cost: toNumber(draft.cost),
        barcode: draft.barcode.trim() === '' ? null : draft.barcode.trim(),
      })),
    );

    if (variantResult.error) {
      // 23505 is the unique constraint of the SKU.
      setError(
        variantResult.code === '23505'
          ? t('products.skuDuplicate')
          : friendlyError(variantResult.error, t),
      );
      setBusy(false);
      return;
    }

    if (removedIds.length > 0) {
      const deleted = await deleteVariants(client, removedIds);

      // A variant that was not removed stays in the database: the screen says
      // so instead of saying "Saved".
      if (deleted.error) {
        setError(friendlyError(deleted.error, t));
        setBusy(false);
        return;
      }

      setRemovedIds([]);
    }

    setSaved(true);
    setBusy(false);
  };

  const onArchive = async () => {
    if (!client || !product) {
      return;
    }

    setBusy(true);

    const result = await setArchived(client, product.id, !product.archived_at);

    if (result.error) {
      setError(friendlyError(result.error, t));
    }

    await load();
    setBusy(false);
  };

  const onDelete = async () => {
    if (!client || !product) {
      return;
    }

    setBusy(true);

    const result = await deleteProduct(client, product.id);

    if (result.error) {
      // 23503 is the foreign key: the product has a stock history.
      setError(
        result.code === '23503' ? t('products.deleteBlocked') : friendlyError(result.error, t),
      );
      setBusy(false);
      setConfirmDelete(false);
      return;
    }

    setBusy(false);
    router.replace('/products');
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.content}>
          <Text style={styles.hint}>{t('common.loading')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!product) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.content}>
          <Text style={styles.error}>{t('products.loadError')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{product.name}</Text>

        {product.archived_at ? <Text style={styles.warning}>{t('products.archived')}</Text> : null}

        <TextField
          label={t('products.name')}
          value={product.name}
          onChangeText={(value) => updateProductField({ name: value })}
        />

        <TextField
          label={t('products.category')}
          value={product.category ?? ''}
          onChangeText={(value) => updateProductField({ category: value })}
        />

        <TextField
          label={t('products.description')}
          value={product.description ?? ''}
          onChangeText={(value) => updateProductField({ description: value })}
          multiline
        />

        <TextField
          label={t('products.imageUrl')}
          value={product.image_url ?? ''}
          onChangeText={(value) => updateProductField({ image_url: value })}
        />

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('products.variants')}</Text>

          {drafts.length === 0 ? <Text style={styles.hint}>{t('products.noVariants')}</Text> : null}

          {drafts.map((draft, index) => (
            <View key={draft.id ?? `new-${index}`} style={styles.variant}>
              <TextField
                label={t('products.sku')}
                value={draft.sku}
                onChangeText={(value) => updateVariant(index, { sku: value })}
              />
              <View style={styles.row}>
                <View style={styles.half}>
                  <TextField
                    label={t('products.size')}
                    value={draft.size}
                    onChangeText={(value) => updateVariant(index, { size: value })}
                  />
                </View>
                <View style={styles.half}>
                  <TextField
                    label={t('products.colour')}
                    value={draft.colour}
                    onChangeText={(value) => updateVariant(index, { colour: value })}
                  />
                </View>
              </View>
              <View style={styles.row}>
                <View style={styles.half}>
                  <TextField
                    label={t('products.price')}
                    value={draft.price}
                    onChangeText={(value) => updateVariant(index, { price: value })}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={styles.half}>
                  <TextField
                    label={t('products.barcode')}
                    value={draft.barcode}
                    onChangeText={(value) => updateVariant(index, { barcode: value })}
                  />
                </View>
              </View>
              <Pressable
                onPress={() => removeVariant(index)}
                accessibilityRole="button"
                accessibilityLabel={t('products.removeVariant')}
                style={styles.link}
              >
                <Text style={styles.linkText}>{t('products.removeVariant')}</Text>
              </Pressable>
            </View>
          ))}

          <PrimaryButton
            title={t('products.addVariant')}
            onPress={addVariant}
            variant="secondary"
          />
        </View>

        {product.source_url ? (
          <Text style={styles.hint}>{`${t('products.source')}: ${product.source_url}`}</Text>
        ) : null}

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {saved ? <Text style={styles.success}>{t('products.saved')}</Text> : null}

        <PrimaryButton title={t('products.save')} onPress={() => void onSave()} loading={busy} />

        <PrimaryButton
          title={product.archived_at ? t('products.unarchive') : t('products.archive')}
          onPress={() => void onArchive()}
          variant="secondary"
          disabled={busy}
        />

        {confirmDelete ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('products.confirmDelete')}</Text>
            <PrimaryButton
              title={t('products.delete')}
              onPress={() => void onDelete()}
              loading={busy}
            />
            <PrimaryButton
              title={t('products.cancel')}
              onPress={() => setConfirmDelete(false)}
              variant="secondary"
            />
          </View>
        ) : (
          <PrimaryButton
            title={t('products.delete')}
            onPress={() => setConfirmDelete(true)}
            variant="secondary"
            disabled={busy}
          />
        )}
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  variant: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  half: {
    flex: 1,
  },
  link: {
    // The target of a link has to be at least 44 points high.
    minHeight: 44,
    justifyContent: 'center',
  },
  linkText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  warning: {
    color: colors.warning,
    fontSize: 13,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  success: {
    color: colors.success,
    fontSize: 13,
  },
});
