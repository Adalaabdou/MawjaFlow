import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { daysAgoUtc, isValidDate, todayUtc } from '@/lib/dates';
import { computeMarginPerProduct, type MarginLine } from '@/features/analytics/reports';
import { useAnalytics } from '@/features/analytics/useAnalytics';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { PeriodPicker } from '@/features/ui/PeriodPicker';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing } from '@/lib/theme';

/** What each product leaves: the margin of the products of a period. */
export default function MarginScreen() {
  const { t } = useTranslation();
  const { currentBusiness } = useBusiness();

  const [from, setFrom] = useState(daysAgoUtc(30));
  const [to, setTo] = useState(todayUtc());
  const [applied, setApplied] = useState({ from: daysAgoUtc(30), to: todayUtc() });

  const range = useMemo(() => ({ from: applied.from, to: applied.to }), [applied]);
  const { loading, error, data } = useAnalytics({ range, withBatches: false });

  const currency = currentBusiness?.currency ?? 'TND';

  /** The period has to be a real one, and the first day before the last. */
  const periodError = useMemo(() => {
    if (!isValidDate(applied.from) || !isValidDate(applied.to)) {
      return t('analytics.errors.date');
    }

    if (applied.from > applied.to) {
      return t('analytics.errors.range');
    }

    return null;
  }, [applied, t]);

  const lines = useMemo(() => {
    if (!data) {
      return [];
    }

    return computeMarginPerProduct({
      products: data.products,
      variants: data.variants,
      movements: data.movements,
    });
  }, [data]);

  const onApply = useCallback(() => {
    setApplied({ from, to });
  }, [from, to]);

  /** One line of the margin. */
  const renderLine = useCallback(
    ({ item: line }: { item: MarginLine }) => (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{line.product}</Text>
        {line.category ? <Text style={styles.cardBody}>{line.category}</Text> : null}

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.qtySold')}</Text>
          <Text style={styles.rowValue}>{line.qtySold}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.revenue')}</Text>
          <Text style={styles.rowValue}>{formatMoney(line.revenue, currency)}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.cost')}</Text>
          <Text style={styles.rowValue}>{formatMoney(line.costOfGoods, currency)}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.margin')}</Text>
          <Text style={[styles.rowValue, styles.rowValueStrong]}>
            {formatMoney(line.margin, currency)}
          </Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>{t('analytics.marginRate')}</Text>
          <Text style={styles.rowValue}>
            {line.marginRate === null ? '—' : `${(line.marginRate * 100).toFixed(1)}%`}
          </Text>
        </View>
      </View>
    ),
    [currency, t],
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* The list is a FlatList: a shop with hundreds of products does not
          mount every card at once. */}
      <FlatList
        data={lines}
        keyExtractor={(line) => line.productId}
        renderItem={renderLine}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <Text style={styles.title}>{t('analytics.margin')}</Text>
            <Text style={styles.hint}>{t('analytics.marginExplanation')}</Text>

            <PeriodPicker
              from={from}
              to={to}
              onChange={(value) => {
                setFrom(value.from);
                setTo(value.to);
              }}
            />

            <PrimaryButton title={t('analytics.apply')} onPress={onApply} />

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            {periodError ? <Text style={styles.error}>{periodError}</Text> : null}
            {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

            {!loading && lines.length === 0 ? (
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
    color: colors.primary,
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
