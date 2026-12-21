import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { PDF_MIME_TYPE, shareFile } from '@/features/files/share';
import { printHtml, htmlToPdf } from '@/features/files/print';
import { buildLabelContent, type LabelContent } from '@/features/labels/label';
import { fetchLabelBatches, type LabelBatch } from '@/features/labels/queries';
import {
  buildSheetHtml,
  clampGrid,
  DEFAULT_GRID,
  labelsPerSheet,
  sheetCount,
  type SheetGrid,
} from '@/features/labels/sheet';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { isRtlLanguage } from '@/i18n/languages';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** The labels of a variant, printed on the paper of the shop. */
export default function LabelsScreen() {
  const { t, i18n } = useTranslation();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [productId, setProductId] = useState<string | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batches, setBatches] = useState<LabelBatch[]>([]);
  const [grid, setGrid] = useState<SheetGrid>(DEFAULT_GRID);
  const [quantity, setQuantity] = useState('1');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    const loaded = await fetchCatalogue(client, businessId);

    setCatalogue(loaded.catalogue);
    setError(friendlyError(loaded.error, t));
    setLoading(false);
  }, [client, businessId, t]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  // The batches of the chosen variant: the label of a batch carries its lot
  // and its expiry date. They are read when the variant is picked, not by an
  // effect, so the screen never waits for a render that does not happen.
  const selectVariant = useCallback(
    async (id: string) => {
      setVariantId(id);
      setBatchId(null);
      setBatches([]);

      if (!client || !businessId) {
        return;
      }

      const result = await fetchLabelBatches(client, businessId, id);

      setBatches(result.rows);
      setError(friendlyError(result.error, t));
    },
    [businessId, client, t],
  );

  /** The product is changed: the variant and the batches are forgotten. */
  const selectProduct = useCallback((id: string) => {
    setProductId(id);
    setVariantId(null);
    setBatchId(null);
    setBatches([]);
  }, []);

  const product = useMemo(
    () => catalogue.products.find((entry) => entry.id === productId) ?? null,
    [catalogue.products, productId],
  );

  const variant = useMemo(
    () => catalogue.variants.find((entry) => entry.id === variantId) ?? null,
    [catalogue.variants, variantId],
  );

  const batch = useMemo(
    () => batches.find((entry) => entry.id === batchId) ?? null,
    [batchId, batches],
  );

  /** The content of the labels: the same for every label of the sheet. */
  const content = useMemo<LabelContent | null>(() => {
    if (!variant || !product) {
      return null;
    }

    return buildLabelContent({
      business: currentBusiness?.name ?? '',
      product: product.name,
      size: variant.size,
      colour: variant.colour,
      sku: variant.sku ?? '',
      price: variant.price ?? null,
      currency: currentBusiness?.currency ?? 'TND',
      variantId: variant.id,
      batchId: batch?.id ?? null,
      lotCode: batch?.lotCode ?? null,
      expiryDate: batch?.expiryDate ?? null,
    });
  }, [batch, currentBusiness, product, variant]);

  /** The number of labels to print. */
  const labelCount = useMemo(() => {
    const parsed = Number.parseInt(quantity, 10);

    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 0;
    }

    return parsed;
  }, [quantity]);

  const perSheet = labelsPerSheet(grid);
  const sheets = sheetCount(labelCount, grid);

  /** The page of the labels, ready to be printed. */
  const buildHtml = useCallback((): string | null => {
    if (!content || labelCount <= 0) {
      return null;
    }

    const contents: LabelContent[] = Array.from({ length: labelCount }, () => content);

    return buildSheetHtml(
      contents,
      {
        size: t('labels.words.size'),
        colour: t('labels.words.colour'),
        lot: t('labels.words.lot'),
        expiry: t('labels.words.expiry'),
        price: t('labels.words.price'),
        sku: t('labels.words.sku'),
      },
      {
        grid,
        rtl: isRtlLanguage(i18n.language),
        language: i18n.language,
      },
    );
  }, [content, grid, i18n.language, labelCount, t]);

  const onPrint = useCallback(async () => {
    const html = buildHtml();

    if (!html) {
      setError(t('labels.errors.noVariant'));
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await printHtml(html);
    } catch {
      setError(t('labels.errors.print'));
    }

    setBusy(false);
  }, [buildHtml, t]);

  const onShare = useCallback(async () => {
    const html = buildHtml();

    if (!html) {
      setError(t('labels.errors.noVariant'));
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const uri = await htmlToPdf(html);
      const shared = await shareFile(uri, {
        mimeType: PDF_MIME_TYPE,
        dialogTitle: t('labels.share'),
      });

      if (!shared) {
        setError(t('labels.errors.share'));
      }
    } catch {
      setError(t('labels.errors.print'));
    }

    setBusy(false);
  }, [buildHtml, t]);

  /** Changes the number of columns or of rows of the page. */
  const changeGrid = useCallback((key: keyof SheetGrid, delta: number) => {
    setGrid((previous) => clampGrid({ ...previous, [key]: previous[key] + delta }));
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('labels.title')}</Text>
        <Text style={styles.hint}>{t('labels.hint')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {loading ? <Text style={styles.hint}>{t('common.loading')}</Text> : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('labels.products')}</Text>

          {catalogue.products.map((entry) => (
            <Pressable
              key={entry.id}
              onPress={() => selectProduct(entry.id)}
              accessibilityRole="button"
              style={[styles.option, entry.id === productId ? styles.optionActive : null]}
            >
              <Text style={styles.optionTitle}>{entry.name}</Text>
            </Pressable>
          ))}
        </View>

        {product ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('labels.variants')}</Text>

            {catalogue.variants
              .filter((entry) => entry.product_id === product.id)
              .map((entry) => (
                <Pressable
                  key={entry.id}
                  onPress={() => void selectVariant(entry.id)}
                  accessibilityRole="button"
                  style={[styles.option, entry.id === variantId ? styles.optionActive : null]}
                >
                  <Text style={styles.optionTitle}>
                    {[entry.size, entry.colour, entry.sku].filter((part) => !!part).join(' · ')}
                  </Text>
                </Pressable>
              ))}
          </View>
        ) : null}

        {variant ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('labels.batches')}</Text>

            <Pressable
              onPress={() => setBatchId(null)}
              accessibilityRole="button"
              style={[styles.option, batchId === null ? styles.optionActive : null]}
            >
              <Text style={styles.optionTitle}>{t('labels.noBatch')}</Text>
            </Pressable>

            {batches.map((entry) => (
              <Pressable
                key={entry.id}
                onPress={() => setBatchId(entry.id)}
                accessibilityRole="button"
                style={[styles.option, entry.id === batchId ? styles.optionActive : null]}
              >
                <Text style={styles.optionTitle}>
                  {[entry.lotCode, entry.expiryDate].filter((part) => !!part).join(' · ') ||
                    t('labels.noLot')}
                </Text>
                <Text style={styles.optionSubtitle}>
                  {t('labels.stock')}: {entry.qty}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('labels.grid')}</Text>

          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t('labels.columns')}</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => changeGrid('columns', -1)}
                accessibilityRole="button"
                accessibilityLabel={`${t('labels.columns')} −`}
                style={styles.stepperButton}
              >
                <Text style={styles.stepperText}>−</Text>
              </Pressable>
              <Text style={styles.stepperValue}>{grid.columns}</Text>
              <Pressable
                onPress={() => changeGrid('columns', 1)}
                accessibilityRole="button"
                accessibilityLabel={`${t('labels.columns')} +`}
                style={styles.stepperButton}
              >
                <Text style={styles.stepperText}>+</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.rowLabel}>{t('labels.rows')}</Text>
            <View style={styles.stepper}>
              <Pressable
                onPress={() => changeGrid('rows', -1)}
                accessibilityRole="button"
                accessibilityLabel={`${t('labels.rows')} −`}
                style={styles.stepperButton}
              >
                <Text style={styles.stepperText}>−</Text>
              </Pressable>
              <Text style={styles.stepperValue}>{grid.rows}</Text>
              <Pressable
                onPress={() => changeGrid('rows', 1)}
                accessibilityRole="button"
                accessibilityLabel={`${t('labels.rows')} +`}
                style={styles.stepperButton}
              >
                <Text style={styles.stepperText}>+</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.hint}>{t('labels.perSheet', { count: perSheet })}</Text>

          <View style={styles.field}>
            <Text style={styles.rowLabel}>{t('labels.quantity')}</Text>
            <TextInput
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="number-pad"
              accessibilityLabel={t('labels.quantity')}
              style={styles.input}
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <Text style={styles.hint}>{t('labels.sheets', { count: sheets })}</Text>
        </View>

        <PrimaryButton
          title={t('labels.print')}
          onPress={() => void onPrint()}
          loading={busy}
          disabled={!content || labelCount <= 0}
        />

        <PrimaryButton
          title={t('labels.share')}
          onPress={() => void onShare()}
          variant="secondary"
          disabled={!content || labelCount <= 0}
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
    gap: 2,
  },
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: '#E6F4FE',
  },
  optionTitle: {
    color: colors.text,
    fontSize: 15,
  },
  optionSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  rowLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  stepperButton: {
    // The target of a button has to be at least 44 points on a side.
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperText: {
    color: colors.text,
    fontSize: 18,
  },
  stepperValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
    minWidth: 24,
    textAlign: 'center',
  },
  field: {
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: 15,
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
