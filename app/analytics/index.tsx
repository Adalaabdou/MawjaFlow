import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { daysAgoUtc, todayUtc } from '@/lib/dates';
import {
  computeBestSellers,
  computeDeadStock,
  computeMarginPerProduct,
} from '@/features/analytics/reports';
import { useAnalytics } from '@/features/analytics/useAnalytics';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing } from '@/lib/theme';

/** The analytics: what sells, what is stuck, and what to expect. */
export default function AnalyticsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { currentBusiness } = useBusiness();

  const range = useMemo(() => ({ from: daysAgoUtc(30), to: todayUtc() }), []);
  const { loading, error, data } = useAnalytics({ range, withBatches: true });

  const currency = currentBusiness?.currency ?? 'TND';

  /** What the sales of the month left. */
  const totalMargin = useMemo(() => {
    if (!data) {
      return 0;
    }

    const lines = computeMarginPerProduct({
      products: data.products,
      variants: data.variants,
      movements: data.movements,
    });

    return lines.reduce((total, line) => total + line.margin, 0);
  }, [data]);

  /** The variant that leaves the shelf the fastest. */
  const topSeller = useMemo(() => {
    if (!data) {
      return null;
    }

    const lines = computeBestSellers({
      products: data.products,
      variants: data.variants,
      movements: data.movements,
    });

    return lines[0] ?? null;
  }, [data]);

  /** The stock that does not move any more. */
  const dead = useMemo(() => {
    if (!data) {
      return { count: 0, value: 0 };
    }

    const lines = computeDeadStock({
      products: data.products,
      variants: data.variants,
      batches: data.batches,
      days: 30,
      today: todayUtc(),
    });

    return {
      count: lines.length,
      value: lines.reduce((total, line) => total + line.value, 0),
    };
  }, [data]);

  const cards = [
    {
      title: t('analytics.margin'),
      hint: t('analytics.marginHint'),
      value: formatMoney(totalMargin, currency),
      route: '/analytics/margin',
    },
    {
      title: t('analytics.bestSellers'),
      hint: t('analytics.bestSellersHint'),
      value: topSeller ? `${topSeller.product} · ${topSeller.qtySold}` : '—',
      route: '/analytics/best-sellers',
    },
    {
      title: t('analytics.deadStock'),
      hint: t('analytics.deadStockHint'),
      value: `${dead.count} · ${formatMoney(dead.value, currency)}`,
      route: '/analytics/dead-stock',
    },
    {
      title: t('analytics.seasonality'),
      hint: t('analytics.seasonalityHint'),
      value: '—',
      route: '/analytics/seasonality',
    },
    {
      title: t('analytics.forecast'),
      hint: t('analytics.forecastHint'),
      value: '—',
      route: '/analytics/forecast',
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('analytics.title')}</Text>
        <Text style={styles.hint}>{t('analytics.hint')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

        {cards.map((card) => (
          <View key={card.route} style={styles.card}>
            <Text style={styles.cardTitle}>{card.title}</Text>
            <Text style={styles.cardHint}>{card.hint}</Text>
            <Text style={styles.cardValue}>{card.value}</Text>

            <Pressable
              onPress={() => router.push(card.route as never)}
              accessibilityRole="link"
              style={styles.link}
            >
              <Text style={styles.linkText}>{t('analytics.open')}</Text>
            </Pressable>
          </View>
        ))}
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
    gap: spacing.xs,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  cardHint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  cardValue: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  link: {
    // The target of a link has to be at least 44 points high.
    minHeight: 44,
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  linkText: {
    color: colors.primary,
    fontSize: 14,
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
