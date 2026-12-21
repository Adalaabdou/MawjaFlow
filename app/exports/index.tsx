import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { htmlToPdf } from '@/features/files/print';
import { PDF_MIME_TYPE, shareBytes, shareFile, XLSX_MIME_TYPE } from '@/features/files/share';
import { fileFormatKey, reportKindKey } from '@/features/exports/keys';
import { reportToHtml } from '@/features/exports/pdf';
import {
  computeExpiring,
  computeMovements,
  computeSales,
  computeValuation,
} from '@/features/exports/reports';
import {
  fetchExpiringInputs,
  fetchMovementInputs,
  fetchSaleInputs,
  fetchValuationInputs,
} from '@/features/exports/queries';
import { translateMovementTypes, translateReport } from '@/features/exports/translate';
import { toReport, type Report } from '@/features/exports/types';
import { buildXlsx } from '@/features/exports/xlsx';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { isRtlLanguage } from '@/i18n/languages';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** The four exports of the accountant. */
const REPORT_KINDS = ['valuation', 'movements', 'expiring', 'sales'] as const;

type ReportKind = (typeof REPORT_KINDS)[number];

/** The two formats of a file. */
const FILE_FORMATS = ['xlsx', 'pdf'] as const;

type FileFormat = (typeof FILE_FORMATS)[number];

/** Today, as `YYYY-MM-DD`. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The first day of the month, as `YYYY-MM-DD`. */
function startOfMonth(): string {
  const date = new Date();

  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
}

/** The exports of the accountant: a spreadsheet or a PDF. */
export default function ExportsScreen() {
  const { t, i18n } = useTranslation();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [kind, setKind] = useState<ReportKind>('valuation');
  const [format, setFormat] = useState<FileFormat>('xlsx');
  const [from, setFrom] = useState(startOfMonth());
  const [to, setTo] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;
  const currency = currentBusiness?.currency ?? 'TND';
  const rtl = isRtlLanguage(i18n.language);

  /** The translated header of every column of the reports. */
  const headers = {
    product: t('exports.columns.product'),
    variant: t('exports.columns.variant'),
    sku: t('exports.columns.sku'),
    qty: t('exports.columns.qty'),
    unitCost: t('exports.columns.unitCost'),
    total: t('exports.columns.total'),
    date: t('exports.columns.date'),
    type: t('exports.columns.type'),
    batch: t('exports.columns.batch'),
    note: t('exports.columns.note'),
    expiryDate: t('exports.columns.expiryDate'),
    daysLeft: t('exports.columns.daysLeft'),
    revenue: t('exports.columns.revenue'),
  };

  /** The title and the subtitle of the report, in the language of the app. */
  const titles = {
    valuation: t('exports.kind.valuation'),
    movements: t('exports.kind.movements'),
    expiring: t('exports.kind.expiring'),
    sales: t('exports.kind.sales'),
  };

  const subtitles = {
    valuation: t('exports.subtitles.valuation', { date: today(), currency }),
    movements: t('exports.subtitles.range', { from, to }),
    expiring: t('exports.subtitles.expiring', { date: today() }),
    sales: t('exports.subtitles.range', { from, to }),
  };

  /** Builds the report of the chosen kind. */
  async function buildReport(): Promise<Report | null> {
    if (!client || !businessId) {
      return null;
    }

    if ((kind === 'movements' || kind === 'sales') && from > to) {
      setError(t('exports.errors.range'));
      return null;
    }

    if (kind === 'valuation') {
      const { rows, error } = await fetchValuationInputs(client, businessId);

      if (error) {
        setError(friendlyError(error, t));
        return null;
      }

      return toReport(computeValuation(rows), {
        title: titles.valuation,
        subtitle: subtitles.valuation,
        headers,
        rtl,
      });
    }

    if (kind === 'expiring') {
      const { rows, error } = await fetchExpiringInputs(client, businessId);

      if (error) {
        setError(friendlyError(error, t));
        return null;
      }

      return toReport(computeExpiring(rows), {
        title: titles.expiring,
        subtitle: subtitles.expiring,
        headers,
        rtl,
      });
    }

    if (kind === 'movements') {
      const { rows, error } = await fetchMovementInputs(client, businessId, { from, to });

      if (error) {
        setError(friendlyError(error, t));
        return null;
      }

      return translateMovementTypes(
        toReport(computeMovements(rows, { from, to }), {
          title: titles.movements,
          subtitle: subtitles.movements,
          headers,
          rtl,
        }),
        (key) => t(key),
      );
    }

    const { rows, error } = await fetchSaleInputs(client, businessId, { from, to });

    if (error) {
      setError(error);
      return null;
    }

    return toReport(computeSales(rows, { from, to }), {
      title: titles.sales,
      subtitle: subtitles.sales,
      headers,
      rtl,
    });
  }

  async function onGenerate(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);

    const report = await buildReport();

    if (!report) {
      setBusy(false);
      return;
    }

    const named = translateReport(report, headers);

    try {
      if (format === 'xlsx') {
        const bytes = await buildXlsx(named);

        const shared = await shareBytes(`mawjaflow-${kind}.xlsx`, bytes, {
          mimeType: XLSX_MIME_TYPE,
          dialogTitle: t('exports.shareTitle'),
        });

        if (!shared) {
          setError(t('exports.errors.share'));
          setBusy(false);
          return;
        }
      } else {
        const html = reportToHtml(named, { language: i18n.language });
        const uri = await htmlToPdf(html);

        const shared = await shareFile(uri, {
          mimeType: PDF_MIME_TYPE,
          dialogTitle: t('exports.shareTitle'),
        });

        if (!shared) {
          setError(t('exports.errors.share'));
          setBusy(false);
          return;
        }
      }

      setNotice(t('exports.done'));
    } catch {
      setError(t('exports.errors.failed'));
    }

    setBusy(false);
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('exports.title')}</Text>
        <Text style={styles.hint}>{t('exports.hint')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('exports.kindLabel')}</Text>

          {REPORT_KINDS.map((entry) => (
            <Pressable
              key={entry}
              onPress={() => setKind(entry)}
              accessibilityRole="button"
              style={[styles.option, entry === kind ? styles.optionActive : null]}
            >
              <Text style={styles.optionTitle}>{t(reportKindKey(entry))}</Text>
            </Pressable>
          ))}
        </View>

        {kind === 'movements' || kind === 'sales' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('exports.period')}</Text>

            <TextField
              label={t('exports.from')}
              value={from}
              onChangeText={setFrom}
              hint={t('exports.dateHint')}
            />

            <TextField
              label={t('exports.to')}
              value={to}
              onChangeText={setTo}
              hint={t('exports.dateHint')}
            />
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('exports.format')}</Text>

          {FILE_FORMATS.map((entry) => (
            <Pressable
              key={entry}
              onPress={() => setFormat(entry)}
              accessibilityRole="button"
              style={[styles.option, entry === format ? styles.optionActive : null]}
            >
              <Text style={styles.optionTitle}>{t(fileFormatKey(entry))}</Text>
            </Pressable>
          ))}
        </View>

        <PrimaryButton
          title={t('exports.generate')}
          onPress={() => void onGenerate()}
          loading={busy}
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
  option: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: '#E6F4FE',
  },
  optionTitle: {
    color: colors.text,
    fontSize: 15,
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
