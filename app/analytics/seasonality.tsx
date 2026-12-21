import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { monthsAgoUtc, todayUtc } from '@/lib/dates';
import { computeSeasonality } from '@/features/analytics/reports';
import { useAnalytics } from '@/features/analytics/useAnalytics';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * How many months of history are read.
 *
 * Two years, so the same month comes back: a month that appears only once
 * cannot show a season.
 */
const MONTHS = 24;

/** How many months of the series are shown. */
const SHOWN = 12;

/** How the sales follow the months. */
export default function SeasonalityScreen() {
  const { t } = useTranslation();
  const { currentBusiness } = useBusiness();

  const range = useMemo(() => ({ from: monthsAgoUtc(MONTHS), to: todayUtc() }), []);
  const { loading, error, data } = useAnalytics({ range, withBatches: false });

  const currency = currentBusiness?.currency ?? 'TND';

  const result = useMemo(() => {
    if (!data) {
      return null;
    }

    return computeSeasonality({
      movements: data.movements,
      months: MONTHS,
      today: todayUtc(),
      variants: data.variants,
    });
  }, [data]);

  const best = useMemo(() => {
    if (!result?.factors) {
      return null;
    }

    return [...result.factors].sort((first, second) => second.factor - first.factor)[0] ?? null;
  }, [result]);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('analytics.seasonality')}</Text>
        <Text style={styles.hint}>{t('analytics.seasonalityExplanation')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

        {result && result.reason === 'not_enough_history' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('analytics.notEnoughHistory')}</Text>
            <Text style={styles.cardBody}>{t('analytics.notEnoughHistoryBody')}</Text>
          </View>
        ) : null}

        {best ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('analytics.strongestMonth')}</Text>
            <Text style={styles.cardBody}>
              {t('analytics.monthNumber', { month: best.month })} ·{' '}
              {t('analytics.timesMore', { factor: best.factor.toFixed(2) })}
            </Text>
          </View>
        ) : null}

        {result?.months.slice(-SHOWN).map((point) => (
          <View key={point.month} style={styles.card}>
            <Text style={styles.cardTitle}>{point.month}</Text>

            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t('analytics.qtySold')}</Text>
              <Text style={styles.rowValue}>{point.qtySold}</Text>
            </View>

            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t('analytics.revenue')}</Text>
              <Text style={styles.rowValue}>{formatMoney(point.revenue, currency)}</Text>
            </View>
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
