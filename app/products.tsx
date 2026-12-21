import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { fetchCatalogue, type Catalogue, type VariantRow } from '@/features/products/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { isRtlLanguage } from '@/i18n/languages';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** The catalogue of the business, with the search and the archive filter. */
export default function ProductsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const result = await fetchCatalogue(client, businessId, { includeArchived: showArchived });

    setCatalogue(result.catalogue);
    setError(friendlyError(result.error, t));
    setLoading(false);
  }, [client, businessId, showArchived, t]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  const variantsOf = (productId: string): VariantRow[] =>
    catalogue.variants.filter((variant) => variant.product_id === productId);

  const firstPrice = (productId: string): number | null => {
    const prices = variantsOf(productId)
      .map((variant) => variant.price)
      .filter((price): price is number => price !== null);

    return prices.length > 0 ? prices[0] : null;
  };

  const needle = search.trim().toLowerCase();

  const products = catalogue.products.filter((product) => {
    if (needle === '') {
      return true;
    }

    return (
      product.name.toLowerCase().includes(needle) ||
      (product.category ?? '').toLowerCase().includes(needle)
    );
  });

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <FlatList
        data={products}
        keyExtractor={(product) => product.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>{t('products.title')}</Text>

            <TextField
              label={t('products.search')}
              value={search}
              onChangeText={setSearch}
              placeholder={t('products.search')}
            />

            <Pressable
              onPress={() => setShowArchived((previous) => !previous)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: showArchived }}
              style={styles.checkboxRow}
            >
              <View style={[styles.checkbox, showArchived && styles.checkboxChecked]}>
                {showArchived ? <Text style={styles.checkboxMark}>✓</Text> : null}
              </View>
              <Text style={styles.checkboxLabel}>{t('products.showArchived')}</Text>
            </Pressable>

            <View style={styles.actions}>
              <View style={styles.actionSlot}>
                <PrimaryButton
                  title={t('products.importFromWebsite')}
                  onPress={() => router.push('/import')}
                  variant="secondary"
                />
              </View>
              <View style={styles.actionSlot}>
                <PrimaryButton
                  title={t('products.addProduct')}
                  onPress={() => router.push('/product/new')}
                />
              </View>
            </View>

            {error ? <Text style={styles.error}>{t('products.loadError')}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <Text style={styles.empty}>{t('common.loading')}</Text>
          ) : (
            <View style={styles.emptyBox}>
              <Text style={styles.empty}>{t('products.empty')}</Text>
              <Text style={styles.hint}>{t('products.emptyHint')}</Text>
            </View>
          )
        }
        renderItem={({ item }) => {
          const price = firstPrice(item.id);
          const variantCount = variantsOf(item.id).length;

          return (
            <Pressable
              onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.id } })}
              accessibilityRole="button"
              style={styles.row}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowSubtitle}>
                  {[
                    item.category,
                    price === null ? null : `${price} ${currentBusiness?.currency ?? 'TND'}`,
                    variantCount > 0
                      ? `${variantCount} ${t('products.variants').toLowerCase()}`
                      : null,
                  ]
                    .filter((part) => !!part)
                    .join(' · ')}
                </Text>
                {item.archived_at ? (
                  <Text style={styles.archived}>{t('products.archived')}</Text>
                ) : null}
              </View>
              <Text style={styles.chevron}>{isRtlLanguage(i18n.language) ? '‹' : '›'}</Text>
            </Pressable>
          );
        }}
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
  header: {
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkboxMark: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  checkboxLabel: {
    color: colors.text,
    fontSize: 14,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionSlot: {
    flexGrow: 1,
    flexBasis: 160,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
  },
  archived: {
    color: colors.warning,
    fontSize: 12,
  },
  chevron: {
    color: colors.textMuted,
    fontSize: 20,
  },
  emptyBox: {
    gap: spacing.xs,
  },
  empty: {
    color: colors.textMuted,
    fontSize: 14,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
