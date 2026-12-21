import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { daysAgoUtc, todayUtc } from '@/lib/dates';
import {
  computeForecast,
  computeSeasonality,
  type ForecastLine,
} from '@/features/analytics/reports';
import { useAnalytics } from '@/features/analytics/useAnalytics';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * How many days of history are read.
 *
 * Two years, so the season of the month can be seen: a month that appears only
 * once cannot show a season.
 */
const WINDOW_DAYS = 730;

/** What to expect in the next week, and why. */
export default function ForecastScreen() {
  const { t } = useTranslation();

  const range = useMemo(() => ({ from: daysAgoUtc(WINDOW_DAYS), to: todayUtc() }), []);
  const { loading, error, data } = useAnalytics({ range, withBatches: false });

  const result = useMemo(() => {
    if (!data) {
      return null;
    }

    const seasonality = computeSeasonality({
      movements: data.movements,
      months: 24,
      today: todayUtc(),
    });

    const lines = computeForecast({
      products: data.products,
      variants: data.variants,
      movements: data.movements,
      windowDays: WINDOW_DAYS,
      today: todayUtc(),
      factors: seasonality.factors,
    });

    return { lines, seasonality };
  }, [data]);

  /** The lines of the forecast, an empty list while the screen waits. */
  const forecastLines = useMemo(() => result?.lines ?? [], [result]);

  /** One line of the forecast: one variant. */
  const renderLine = useCallback(
    ({ item: line }: { item: ForecastLine }) => (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{line.product}</Text>
        <Text style={styles.cardBody}>{line.variant}</Text>

        <Text style={styles.explanation}>
          {t('analytics.forecastAverage', { average: line.averageDailySales.toFixed(2) })}
        </Text>

        {line.seasonalFactor !== 1 ? (
          <Text style={styles.explanation}>
            {t('analytics.forecastSeason', { factor: line.seasonalFactor.toFixed(2) })}
          </Text>
        ) : null}

        <Text style={styles.explanation}>
          {t('analytics.forecastResult', { forecast: line.forecast7Days.toFixed(1) })}
        </Text>

        {!line.enoughData ? (
          <Text style={styles.warning}>{t('analytics.forecastNotEnough')}</Text>
        ) : null}

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.historyDays')}</Text>
          <Text style={styles.rowValue}>{line.historyDays}</Text>
        </View>
      </View>
    ),
    [t],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* The list is a FlatList: a shop with hundreds of variants does not
          mount every card at once. */}
      <FlatList
        data={forecastLines}
        keyExtractor={(line) => line.variantId}
        renderItem={renderLine}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>{t('analytics.forecast')}</Text>
            <Text style={styles.hint}>{t('analytics.forecastExplanation')}</Text>

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

            {!loading && forecastLines.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardBody}>{t('analytics.empty')}</Text>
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
  explanation: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  warning: {
    color: colors.warning,
    fontSize: 12,
    marginTop: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginTop: spacing.xs,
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
