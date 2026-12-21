import { Link, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBusiness } from '@/features/business/BusinessProvider';
import { configureNotifications, registerPushToken } from '@/features/push/token';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import { partitionExpiring } from '@/features/stock/expiry';
import {
  fetchExpiringBatches,
  fetchStockSummary,
  type ExpiringBatchRow,
  type VariantStockRow,
} from '@/features/stock/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { LanguageSwitcher } from '@/i18n/components/LanguageSwitcher';
import { isRtlLanguage } from '@/i18n/languages';
import { todayUtc } from '@/lib/dates';
import { getMissingEnvKeys } from '@/lib/env';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** One number of the alerts, with the screen it opens. */
interface AlertTile {
  /** The translation key of the label of the tile. */
  labelKey:
    | 'dashboard.tiles.lowStock'
    | 'dashboard.tiles.toOrder'
    | 'dashboard.tiles.expiringSoon'
    | 'dashboard.tiles.expired';
  value: number;
  /** The screen the tile opens. */
  route: '/stock/reorder' | '/stock/expiry';
}

/** The dashboard: the business, the alerts and the actions. */
export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { currentBusiness, currentRole } = useBusiness();
  const client = useSupabaseClient();

  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [stock, setStock] = useState<VariantStockRow[]>([]);
  const [batches, setBatches] = useState<ExpiringBatchRow[]>([]);
  const [pushOff, setPushOff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const missingEnvKeys = getMissingEnvKeys();
  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    // The three questions are asked at the same time: the screen waits for the
    // three of them anyway.
    const [loaded, summary, expiring] = await Promise.all([
      fetchCatalogue(client, businessId),
      fetchStockSummary(client, businessId),
      fetchExpiringBatches(client, businessId),
    ]);

    setCatalogue(loaded.catalogue);
    setStock(summary.rows);
    setBatches(expiring.rows);

    // Without this the screen would show zeros, and the shopkeeper would think
    // everything is fine while the phone is simply offline.
    setError(friendlyError(summary.error ?? loaded.error ?? expiring.error, t));
  }, [businessId, client, t]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  // The phone registers its push token: the scheduled Edge Function uses it to
  // send the alerts of the business.
  useEffect(() => {
    if (!client || !businessId || !user) {
      return;
    }

    const timer = setTimeout(() => {
      configureNotifications();

      void registerPushToken(client, businessId, user.id).then((result) => {
        setPushOff(result.reason === 'no_permission');
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [businessId, client, user]);

  const onSignOut = async () => {
    await signOut();
    router.replace('/sign-in');
  };

  const roleLabel =
    currentRole === 'owner'
      ? t('home.roleOwner')
      : currentRole === 'staff'
        ? t('home.roleStaff')
        : '—';

  const lowStock = stock.filter((row) => row.is_low_stock).length;
  const toOrder = stock.filter((row) => row.needs_reorder).length;

  // The rule of the expiry is the one of the app, so the numbers of the
  // dashboard and the ones of the expiry screen always agree.
  const expiring = partitionExpiring(batches, todayUtc());
  const expiringSoon = expiring.expiringSoon.length;
  const expired = expiring.expired.length;

  // The chevron points to the end of the line: it follows the direction of the
  // language.
  const chevron = isRtlLanguage(i18n.language) ? '‹' : '›';

  const tiles: AlertTile[] = [
    { labelKey: 'dashboard.tiles.lowStock', value: lowStock, route: '/stock/reorder' },
    { labelKey: 'dashboard.tiles.toOrder', value: toOrder, route: '/stock/reorder' },
    { labelKey: 'dashboard.tiles.expiringSoon', value: expiringSoon, route: '/stock/expiry' },
    { labelKey: 'dashboard.tiles.expired', value: expired, route: '/stock/expiry' },
  ];

  // The three variants that have to be ordered the soonest.
  const topSuggestions = stock
    .filter((row) => row.needs_reorder)
    .sort((first, second) => {
      const firstCover = first.days_of_cover ?? Number.POSITIVE_INFINITY;
      const secondCover = second.days_of_cover ?? Number.POSITIVE_INFINITY;

      return firstCover - secondCover;
    })
    .slice(0, 3);

  /** The name of the product of a variant. */
  const productNameOf = (variantId: string): string => {
    const variant = catalogue.variants.find((entry) => entry.id === variantId);

    if (!variant) {
      return '—';
    }

    return catalogue.products.find((entry) => entry.id === variant.product_id)?.name ?? '—';
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headRow}>
          <View style={styles.headText}>
            <Text style={styles.title}>{currentBusiness?.name ?? t('app.name')}</Text>
            <Text style={styles.tagline}>{t('app.tagline')}</Text>
          </View>
          <Text style={styles.role}>{roleLabel}</Text>
        </View>

        <View style={styles.tiles}>
          {tiles.map((tile) => (
            <Pressable
              key={tile.labelKey}
              onPress={() => router.push(tile.route)}
              accessibilityRole="button"
              style={styles.tile}
            >
              <Text style={styles.tileValue}>{tile.value}</Text>
              <Text style={styles.tileLabel}>{t(tile.labelKey)}</Text>
            </Pressable>
          ))}
        </View>

        {error ? (
          <View style={styles.card}>
            <Text style={styles.warningText} accessibilityLiveRegion="polite">
              {error}
            </Text>
          </View>
        ) : null}

        {topSuggestions.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('dashboard.toOrder')}</Text>

            {topSuggestions.map((row) => (
              <Link key={row.variant_id} href="/stock/reorder" asChild>
                <Pressable style={styles.row} accessibilityRole="link">
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{productNameOf(row.variant_id)}</Text>
                    <Text style={styles.rowSubtitle}>
                      {t('dashboard.stock')}: {row.stock_qty} · {t('dashboard.suggested')}:{' '}
                      {row.suggested_qty}
                    </Text>
                  </View>
                  <Text style={styles.chevron}>{chevron}</Text>
                </Pressable>
              </Link>
            ))}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('dashboard.actions')}</Text>

          <View style={styles.actions}>
            <View style={styles.actionSlot}>
              <PrimaryButton title={t('home.openTag')} onPress={() => router.push('/tag/index')} />
            </View>
            <View style={styles.actionSlot}>
              <PrimaryButton
                title={t('home.openStock')}
                onPress={() => router.push('/stock/index')}
                variant="secondary"
              />
            </View>
            <View style={styles.actionSlot}>
              <PrimaryButton
                title={t('home.openStocktake')}
                onPress={() => router.push('/stock/stocktake')}
                variant="secondary"
              />
            </View>
            <View style={styles.actionSlot}>
              <PrimaryButton
                title={t('home.openInspectTag')}
                onPress={() => router.push('/tag/inspect')}
                variant="secondary"
              />
            </View>
            <View style={styles.actionSlot}>
              <PrimaryButton
                title={t('home.openLabels')}
                onPress={() => router.push('/labels/index')}
                variant="secondary"
              />
            </View>
            <View style={styles.actionSlot}>
              <PrimaryButton
                title={t('home.openExports')}
                onPress={() => router.push('/exports/index')}
                variant="secondary"
              />
            </View>
            <View style={styles.actionSlot}>
              <PrimaryButton
                title={t('home.openAnalytics')}
                onPress={() => router.push('/analytics/index')}
                variant="secondary"
              />
            </View>
            <View style={styles.actionSlot}>
              <PrimaryButton
                title={t('home.openIdeas')}
                onPress={() => router.push('/ideas/index')}
                variant="secondary"
              />
            </View>
          </View>
        </View>

        {pushOff ? (
          <View style={styles.card}>
            <Text style={styles.warningText}>{t('push.off')}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('language.label')}</Text>
          <LanguageSwitcher />
        </View>

        {missingEnvKeys.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.warningText}>{t('env.missing')}</Text>
            <Text style={styles.hint}>
              {t('env.missingKeys', { keys: missingEnvKeys.join(', ') })}
            </Text>
            <Text style={styles.hint}>{t('env.hint')}</Text>
          </View>
        ) : null}

        <PrimaryButton
          title={t('common.signOut')}
          onPress={() => void onSignOut()}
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
    gap: spacing.lg,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  tagline: {
    color: colors.textMuted,
    fontSize: 14,
  },
  role: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    flexGrow: 1,
    flexBasis: 140,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 2,
  },
  tileValue: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  tileLabel: {
    color: colors.textMuted,
    fontSize: 12,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionSlot: {
    flexGrow: 1,
    flexBasis: 150,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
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
  chevron: {
    color: colors.textMuted,
    fontSize: 20,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  warningText: {
    color: colors.warning,
    fontSize: 13,
  },
});
