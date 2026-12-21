import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { todayUtc } from '@/lib/dates';
import { computeDeadStock, type DeadStockLine } from '@/features/analytics/reports';
import { useAnalytics } from '@/features/analytics/useAnalytics';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing } from '@/lib/theme';

/** The numbers of days without a movement the shop can choose. */
const DEAD_DAYS = [30, 60, 90];

/** The stock that does not move any more. */
export default function DeadStockScreen() {
  const { t } = useTranslation();
  const { currentBusiness } = useBusiness();

  const [days, setDays] = useState(30);

  const { loading, error, data } = useAnalytics({
    range: { from: todayUtc(), to: todayUtc() },
    withBatches: true,
    withSales: false,
  });

  const currency = currentBusiness?.currency ?? 'TND';

  const lines = useMemo(() => {
    if (!data) {
      return [];
    }

    return computeDeadStock({
      products: data.products,
      variants: data.variants,
      batches: data.batches,
      days,
      today: todayUtc(),
    });
  }, [data, days]);

  const totalValue = lines.reduce((total, line) => total + line.value, 0);

  /** One line of the dead stock: one batch that did not move. */
  const renderLine = useCallback(
    ({ item: line }: { item: DeadStockLine }) => (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{line.product}</Text>
        <Text style={styles.cardBody}>{line.variant}</Text>
        {line.lotCode ? (
          <Text style={styles.cardBody}>
            {t('analytics.lot')}: {line.lotCode}
          </Text>
        ) : null}

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.qty')}</Text>
          <Text style={styles.rowValue}>{line.qty}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.value')}</Text>
          <Text style={styles.rowValue}>{formatMoney(line.value, currency)}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.daysSince')}</Text>
          <Text style={styles.rowValue}>
            {line.daysSinceLastMovement === null
              ? t('analytics.neverMoved')
              : t('analytics.daysCount', { count: line.daysSinceLastMovement })}
          </Text>
        </View>
      </View>
    ),
    [currency, t],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* The list is a FlatList: a shop with hundreds of batches does not
          mount every card at once. */}
      <FlatList
        data={lines}
        keyExtractor={(line) => line.batchId}
        renderItem={renderLine}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>{t('analytics.deadStock')}</Text>
            <Text style={styles.hint}>{t('analytics.deadStockExplanation')}</Text>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t('analytics.days')}</Text>

              <View style={styles.choices}>
                {DEAD_DAYS.map((value) => (
                  <Pressable
                    key={value}
                    onPress={() => setDays(value)}
                    accessibilityRole="button"
                    style={[styles.choice, value === days ? styles.choiceActive : null]}
                  >
                    <Text style={styles.choiceText}>{value}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

            {!loading && lines.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardBody}>{t('analytics.deadStockEmpty')}</Text>
              </View>
            ) : null}

            {lines.length > 0 ? (
              <View style={styles.card}>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>{t('analytics.deadStockTotal')}</Text>
                  <Text style={[styles.rowValue, styles.rowValueStrong]}>
                    {formatMoney(totalValue, currency)}
                  </Text>
                </View>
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
  choices: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  choice: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  choiceActive: {
    borderColor: colors.primary,
    backgroundColor: '#E6F4FE',
  },
  choiceText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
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
  rowValueStrong: {
    color: colors.danger,
    fontSize: 16,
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
