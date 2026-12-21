import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBusiness } from '@/features/business/BusinessProvider';
import { TagError } from '@/features/nfc/tagErrors';
import {
  cancelScan,
  describeContent,
  scanTag,
  writeTagUrl,
  type TagScanResult,
} from '@/features/nfc/tagSession';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import {
  decideTagAction,
  findTagUrl,
  type ExistingTagSummary,
  type TagDecision,
} from '@/features/tags/decision';
import { tagDatabaseErrorKey, tagErrorKey } from '@/features/tags/errorKeys';
import {
  assignTag,
  ensureDefaultVariant,
  findBatch,
  findOrCreateBatch,
  findTagByUid,
  recordReceive,
  releaseTag,
  reserveTag,
  type TagRow,
} from '@/features/tags/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { isRtlLanguage } from '@/i18n/languages';
import { env } from '@/lib/env';
import { buildTagUrl, createShortId } from '@/lib/tag-id';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** The steps of the flow, in order. */
type Step = 'product' | 'variant' | 'stock' | 'scan' | 'confirm' | 'write' | 'done';

/** What the screen shows when the sticker is ready. */
interface TagResult {
  shortId: string;
  url: string;
  productName: string;
  lot: string | null;
  expiry: string | null;
  quantity: number;
}

/** The number of the quantity, or null when the value is not a number. */
function parseQuantity(value: string): number | null {
  const parsed = Number.parseFloat(value.trim().replace(',', '.'));

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** True when the date is a real date in the YYYY-MM-DD format. */
function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** The addresses and the identifiers are shown with a fixed width font. */
const monoStyle: TextStyle = {
  color: colors.text,
  fontSize: 14,
  fontFamily: 'monospace',
};

/** Tagging screen: the sticker is read before it is written. */
export default function TagScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { user } = useAuth();
  const { currentBusiness } = useBusiness();

  const [step, setStep] = useState<Step>('product');
  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [search, setSearch] = useState('');
  const [productId, setProductId] = useState<string | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [lotCode, setLotCode] = useState('');
  const [expiry, setExpiry] = useState('');
  const [scan, setScan] = useState<TagScanResult | null>(null);
  const [existing, setExisting] = useState<TagRow | null>(null);
  const [decision, setDecision] = useState<TagDecision | null>(null);
  const [existingBatch, setExistingBatch] = useState<{
    lot: string | null;
    qty: number | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TagResult | null>(null);

  const businessId = currentBusiness?.id ?? null;

  const load = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    const loaded = await fetchCatalogue(client, businessId);

    setCatalogue(loaded.catalogue);

    // Without this the screen shows an empty list with no word: the user cannot
    // tell an empty catalogue from a failed read.
    setError(friendlyError(loaded.error, t));
  }, [client, businessId, t]);

  useEffect(() => {
    // The load is scheduled on the next tick, the effect itself never sets a state.
    const timer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(timer);
  }, [load]);

  const product = catalogue.products.find((entry) => entry.id === productId) ?? null;
  const variants = catalogue.variants.filter((variant) => variant.product_id === productId);
  const variant = catalogue.variants.find((entry) => entry.id === variantId) ?? null;

  /** The product a sticker is linked to, for the confirmation panel. */
  const productNameOf = useCallback(
    (tag: TagRow | null): string | null => {
      if (!tag?.variant_id) {
        return null;
      }

      const linkedVariant = catalogue.variants.find((entry) => entry.id === tag.variant_id);

      if (!linkedVariant) {
        return null;
      }

      return (
        catalogue.products.find((entry) => entry.id === linkedVariant.product_id)?.name ?? null
      );
    },
    [catalogue],
  );

  /** Reads the sticker and decides what to do with it. */
  const onScan = useCallback(async () => {
    if (!client) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const read = await scanTag({ alertMessage: t('tag.scanAlert') });
      const found = await findTagByUid(client, read.uid);

      if (found.error) {
        setError(t('tag.errors.lookup'));
        setBusy(false);
        return;
      }

      const summary = {
        uid: read.uid,
        hasContent: read.hasContent,
        content: describeContent(read),
        url: findTagUrl(read.records),
      };

      const existingSummary: ExistingTagSummary | null = found.tag
        ? {
            uid: found.tag.uid,
            shortId: found.tag.short_id,
            status: found.tag.status,
            lockedAt: found.tag.locked_at,
            productName: productNameOf(found.tag),
            batchLot: null,
          }
        : null;

      setScan(read);
      setExisting(found.tag);

      // The decision tells what happens next: a locked sticker is refused, a
      // sticker that holds something asks for a confirmation.
      const taken = decideTagAction(summary, existingSummary);

      setDecision(taken);

      if (found.tag?.batch_id && businessId) {
        const batch = await findBatch(client, businessId, found.tag.batch_id);

        setExistingBatch({ lot: batch.lot, qty: batch.qty });
      } else {
        setExistingBatch(null);
      }

      if (taken.kind === 'refuse') {
        setError(t('tag.errors.locked'));
        setStep('scan');
        setBusy(false);
        return;
      }

      setStep(taken.kind === 'confirm' ? 'confirm' : 'write');
      setBusy(false);
    } catch (caught) {
      const code = caught instanceof TagError ? caught.code : 'unknown';

      setError(t(tagErrorKey(code)));
      setBusy(false);
    }
  }, [businessId, client, productNameOf, t]);

  /** Creates the default variant of a product that has none. */
  const onCreateDefaultVariant = useCallback(async () => {
    if (!client || !businessId || !product) {
      return;
    }

    setBusy(true);
    setError(null);

    const created = await ensureDefaultVariant(client, businessId, product);

    if (created.error || !created.variantId) {
      setError(t('tag.errors.save'));
      setBusy(false);
      return;
    }

    await load();

    setVariantId(created.variantId);
    setStep('stock');
    setBusy(false);
  }, [businessId, client, load, product, t]);

  /** Writes on the sticker, checks it, and saves the link. */
  const onWrite = useCallback(async () => {
    if (!client || !businessId || !scan || !variant || !user) {
      return;
    }

    const amount = parseQuantity(quantity);

    if (amount === null) {
      setError(t('tag.quantityInvalid'));
      return;
    }

    setBusy(true);
    setError(null);

    // A sticker that is already known keeps its short identifier: the address
    // printed on it stays the same.
    const shortId = existing?.short_id || (await createShortId());
    const url = buildTagUrl(env.appUrl, shortId);

    // The identifier is reserved before the write: a sticker that belongs to
    // another business is refused here, before anything is written on it.
    let tagId = existing?.id ?? null;
    let reserved = false;

    if (!tagId) {
      const reservation = await reserveTag(client, businessId, {
        uid: scan.uid,
        shortId,
        tagUrl: url,
      });

      if (reservation.error || !reservation.tagId) {
        setError(t(tagDatabaseErrorKey(reservation.code)));
        setBusy(false);
        return;
      }

      tagId = reservation.tagId;
      reserved = true;
    }

    try {
      // The write is followed by a read back: the address has to come back.
      await writeTagUrl(url, { expectedUid: scan.uid, alertMessage: t('tag.scanAlert') });
    } catch (caught) {
      // Nothing was written: the reservation is not needed anymore.
      if (reserved && tagId) {
        await releaseTag(client, tagId);
      }

      const code = caught instanceof TagError ? caught.code : 'unknown';

      setError(t(tagErrorKey(code)));
      setBusy(false);
      return;
    }

    // The sticker now holds the address: the link has to be saved.
    // A sticker that was already linked to the same variant keeps its batch,
    // the stock was already received and is not counted twice.
    const alreadyReceived = existing?.batch_id && existing.variant_id === variant.id;
    let batchId = alreadyReceived ? existing.batch_id : null;

    if (!batchId) {
      const batch = await findOrCreateBatch(client, businessId, {
        variantId: variant.id,
        lotCode: lotCode.trim() === '' ? null : lotCode.trim(),
        expiryDate: expiry.trim() === '' ? null : expiry.trim(),
      });

      if (batch.error || !batch.batchId) {
        setError(t('tag.errors.writtenNotSaved'));
        setBusy(false);
        return;
      }

      batchId = batch.batchId;

      const movement = await recordReceive(client, {
        businessId,
        variantId: variant.id,
        batchId,
        qty: amount,
        userId: user.id,
        note: lotCode.trim() === '' ? null : lotCode.trim(),
      });

      if (movement.error) {
        setError(t('tag.errors.writtenNotSaved'));
        setBusy(false);
        return;
      }
    }

    const assigned = await assignTag(client, tagId, {
      variantId: variant.id,
      batchId,
      tagUrl: url,
    });

    if (assigned.error) {
      setError(t('tag.errors.writtenNotSaved'));
      setBusy(false);
      return;
    }

    setResult({
      shortId,
      url,
      productName: product?.name ?? '',
      lot: lotCode.trim() === '' ? null : lotCode.trim(),
      expiry: expiry.trim() === '' ? null : expiry.trim(),
      quantity: amount,
    });
    setStep('done');
    setBusy(false);
  }, [businessId, client, existing, expiry, lotCode, product, quantity, scan, t, user, variant]);

  /** Starts the flow again, with the same product and the same variant. */
  const onTagAnother = useCallback(() => {
    setScan(null);
    setExisting(null);
    setDecision(null);
    setExistingBatch(null);
    setResult(null);
    setError(null);
    setQuantity('1');
    setLotCode('');
    setExpiry('');
    setStep('scan');
  }, []);

  const needle = search.trim().toLowerCase();
  const products = catalogue.products.filter(
    (entry) =>
      needle === '' ||
      entry.name.toLowerCase().includes(needle) ||
      (entry.category ?? '').toLowerCase().includes(needle),
  );

  // The expiry date is optional, but when it is written it has to be a date.
  const expiryValid = expiry.trim() === '' || isValidDate(expiry.trim());

  const confirmReasons = decision?.kind === 'confirm' ? decision.reasons : [];

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('tag.title')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        {step === 'product' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('tag.chooseProduct')}</Text>

            <TextField
              label={t('tag.search')}
              value={search}
              onChangeText={setSearch}
              placeholder={t('tag.search')}
            />

            {products.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.empty}>{t('tag.noProduct')}</Text>
                <Text style={styles.hint}>{t('tag.noProductHint')}</Text>
              </View>
            ) : (
              products.map((entry) => (
                <Pressable
                  key={entry.id}
                  onPress={() => {
                    setProductId(entry.id);
                    setVariantId(null);
                    setStep('variant');
                  }}
                  accessibilityRole="button"
                  style={styles.row}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{entry.name}</Text>
                    {entry.category ? (
                      <Text style={styles.rowSubtitle}>{entry.category}</Text>
                    ) : null}
                  </View>
                  <Text style={styles.chevron}>{isRtlLanguage(i18n.language) ? '‹' : '›'}</Text>
                </Pressable>
              ))
            )}
          </View>
        ) : null}

        {step === 'variant' && product ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('tag.variantsOf', { name: product.name })}</Text>

            {variants.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.empty}>{t('tag.noVariant')}</Text>
                <PrimaryButton
                  title={t('tag.createDefaultVariant')}
                  onPress={() => void onCreateDefaultVariant()}
                  loading={busy}
                />
              </View>
            ) : (
              variants.map((entry) => (
                <Pressable
                  key={entry.id}
                  onPress={() => {
                    setVariantId(entry.id);
                    setStep('stock');
                  }}
                  accessibilityRole="button"
                  style={styles.row}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>
                      {[entry.size, entry.colour].filter((part) => !!part).join(' · ') ||
                        t('tag.defaultVariant')}
                    </Text>
                    {entry.sku ? <Text style={styles.rowSubtitle}>{entry.sku}</Text> : null}
                  </View>
                  <Text style={styles.chevron}>{isRtlLanguage(i18n.language) ? '‹' : '›'}</Text>
                </Pressable>
              ))
            )}

            <PrimaryButton
              title={t('common.back')}
              onPress={() => setStep('product')}
              variant="secondary"
            />
          </View>
        ) : null}

        {step === 'stock' && variant ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('tag.stockDetails')}</Text>

            <TextField
              label={t('tag.quantity')}
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="decimal-pad"
              hint={t('tag.quantityHint')}
            />

            <TextField
              label={t('tag.lot')}
              value={lotCode}
              onChangeText={setLotCode}
              placeholder={t('tag.lotPlaceholder')}
              hint={t('tag.lotHint')}
            />

            <TextField
              label={t('tag.expiry')}
              value={expiry}
              onChangeText={setExpiry}
              placeholder="YYYY-MM-DD"
              hint={t('tag.expiryHint')}
              error={expiryValid ? null : t('tag.expiryInvalid')}
            />

            <PrimaryButton
              title={t('tag.toScan')}
              onPress={() => setStep('scan')}
              disabled={parseQuantity(quantity) === null || !expiryValid}
            />

            <PrimaryButton
              title={t('common.back')}
              onPress={() => setStep('variant')}
              variant="secondary"
            />
          </View>
        ) : null}

        {step === 'scan' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('tag.scanTitle')}</Text>
            <Text style={styles.hint}>{t('tag.scanHint')}</Text>

            {busy ? (
              <>
                <Text style={styles.waiting}>{t('tag.scanning')}</Text>
                <PrimaryButton
                  title={t('tag.cancelScan')}
                  onPress={() => void cancelScan()}
                  variant="secondary"
                />
              </>
            ) : (
              <PrimaryButton
                title={t('tag.scanButton')}
                onPress={() => void onScan()}
                loading={busy}
              />
            )}

            {scan && !busy ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('tag.readTitle')}</Text>
                <Text style={styles.cardBody}>
                  {t('tag.uid')}: {scan.uid}
                </Text>
                <Text style={styles.cardBody}>
                  {scan.hasContent ? t('tag.readContent') : t('tag.readEmpty')}
                </Text>
                {scan.hasContent ? <Text style={monoStyle}>{describeContent(scan)}</Text> : null}
              </View>
            ) : null}

            <PrimaryButton
              title={t('common.back')}
              onPress={() => setStep('stock')}
              variant="secondary"
            />
          </View>
        ) : null}

        {step === 'confirm' && scan ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('tag.confirmTitle')}</Text>

            <View style={styles.card}>
              <Text style={styles.cardBody}>
                {t('tag.uid')}: {scan.uid}
              </Text>

              {confirmReasons.includes('already_linked') && existing ? (
                <>
                  <Text style={styles.cardTitle}>{t('tag.confirmLinked')}</Text>
                  <Text style={styles.cardBody}>
                    {productNameOf(existing) ?? t('tag.unknownProduct')}
                  </Text>
                  {existingBatch?.lot ? (
                    <Text style={styles.cardBody}>
                      {t('tag.batch')}: {existingBatch.lot}
                    </Text>
                  ) : null}
                  {existingBatch?.qty !== null && existingBatch?.qty !== undefined ? (
                    <Text style={styles.cardBody}>
                      {t('tag.quantity')}: {existingBatch.qty}
                    </Text>
                  ) : null}
                </>
              ) : null}

              {scan.hasContent ? (
                <>
                  <Text style={styles.cardTitle}>{t('tag.confirmContent')}</Text>
                  <Text style={monoStyle}>{describeContent(scan)}</Text>
                  {confirmReasons.includes('own_content') ? (
                    <Text style={styles.hint}>{t('tag.confirmOwnContent')}</Text>
                  ) : null}
                </>
              ) : null}
            </View>

            <Text style={styles.hint}>{t('tag.confirmQuestion')}</Text>

            <PrimaryButton title={t('tag.confirmOverwrite')} onPress={() => setStep('write')} />

            <PrimaryButton
              title={t('tag.confirmCancel')}
              onPress={() => {
                setScan(null);
                setExisting(null);
                setDecision(null);
                setStep('scan');
              }}
              variant="secondary"
            />
          </View>
        ) : null}

        {step === 'write' && scan ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('tag.writeTitle')}</Text>
            <Text style={styles.hint}>{t('tag.writeHint')}</Text>

            <View style={styles.card}>
              <Text style={styles.cardBody}>
                {t('tag.uid')}: {scan.uid}
              </Text>
              {product ? <Text style={styles.cardBody}>{product.name}</Text> : null}
            </View>

            {busy ? (
              <Text style={styles.waiting}>{t('tag.writing')}</Text>
            ) : (
              <PrimaryButton title={t('tag.writeButton')} onPress={() => void onWrite()} />
            )}

            <PrimaryButton
              title={t('common.back')}
              onPress={() => setStep('scan')}
              variant="secondary"
            />
          </View>
        ) : null}

        {step === 'done' && result ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('tag.doneTitle')}</Text>

            <View style={styles.card}>
              <Text style={styles.cardBody}>{t('tag.doneBody')}</Text>
              <Text style={styles.cardTitle}>{t('tag.doneShortId')}</Text>
              <Text style={monoStyle}>{result.shortId}</Text>
              <Text style={styles.cardTitle}>{t('tag.doneUrl')}</Text>
              <Text style={monoStyle}>{result.url}</Text>
              {result.productName ? (
                <Text style={styles.cardBody}>
                  {t('tag.doneProduct')}: {result.productName}
                </Text>
              ) : null}
              {result.lot ? (
                <Text style={styles.cardBody}>
                  {t('tag.batch')}: {result.lot}
                </Text>
              ) : null}
              {result.expiry ? (
                <Text style={styles.cardBody}>
                  {t('tag.expiry')}: {result.expiry}
                </Text>
              ) : null}
              <Text style={styles.cardBody}>
                {t('tag.doneQuantity')}: {result.quantity}
              </Text>
            </View>

            <PrimaryButton title={t('tag.tagAnother')} onPress={onTagAnother} />

            <PrimaryButton
              title={t('tag.openInspect')}
              onPress={() => router.push('/tag/inspect')}
              variant="secondary"
            />
          </View>
        ) : null}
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
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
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
    fontSize: 15,
    fontWeight: '600',
    marginTop: spacing.xs,
  },
  cardBody: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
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
  chevron: {
    color: colors.textMuted,
    fontSize: 20,
  },
  emptyBox: {
    gap: spacing.sm,
  },
  empty: {
    color: colors.textMuted,
    fontSize: 14,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  waiting: {
    color: colors.text,
    fontSize: 15,
    textAlign: 'center',
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
