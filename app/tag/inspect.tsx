import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { TagError } from '@/features/nfc/tagErrors';
import {
  cancelScan,
  describeContent,
  lockTag,
  scanTag,
  type TagScanResult,
} from '@/features/nfc/tagSession';
import { fetchCatalogue, type Catalogue } from '@/features/products/queries';
import { tagDatabaseErrorKey, tagErrorKey } from '@/features/tags/errorKeys';
import { findBatch, findTagByUid, setTagLock, type TagRow } from '@/features/tags/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

/** What the screen knows about the sticker after reading it. */
interface InspectedTag {
  scan: TagScanResult;
  /** The row of the database, null when this business does not know it. */
  tag: TagRow | null;
  /** The name of the product the sticker is linked to. */
  productName: string | null;
  /** The lot and the quantity of the batch. */
  lot: string | null;
  qty: number | null;
}

/** The identifiers and the addresses are shown with a fixed width font. */
const monoStyle: TextStyle = {
  color: colors.text,
  fontSize: 14,
  fontFamily: 'monospace',
};

/** Inspect screen: read a sticker, see what it holds, lock it. */
export default function InspectTagScreen() {
  const { t } = useTranslation();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [inspected, setInspected] = useState<InspectedTag | null>(null);
  const [catalogue, setCatalogue] = useState<Catalogue>({ products: [], variants: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmLock, setConfirmLock] = useState(false);
  const [confirmUnlock, setConfirmUnlock] = useState(false);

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

  /** The name of the product a sticker is linked to. */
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

  /** Reads the sticker and shows what it holds. */
  const onScan = useCallback(async () => {
    if (!client) {
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    setConfirmLock(false);
    setConfirmUnlock(false);

    try {
      const read = await scanTag({ alertMessage: t('tag.scanAlert') });
      const found = await findTagByUid(client, read.uid);

      if (found.error) {
        setError(t('tag.errors.lookup'));
        setBusy(false);
        return;
      }

      let lot: string | null = null;
      let qty: number | null = null;

      if (found.tag?.batch_id && businessId) {
        const batch = await findBatch(client, businessId, found.tag.batch_id);

        lot = batch.lot;
        qty = batch.qty;
      }

      setInspected({
        scan: read,
        tag: found.tag,
        productName: productNameOf(found.tag),
        lot,
        qty,
      });
      setBusy(false);
    } catch (caught) {
      const code = caught instanceof TagError ? caught.code : 'unknown';

      setError(t(tagErrorKey(code)));
      setBusy(false);
    }
  }, [businessId, client, productNameOf, t]);

  /**
   * Locks the sticker.
   *
   * The lock of the database comes first: it is the decision of the user and it
   * is reversible. The physical lock of the tag is done after, when the device
   * is able to do it.
   */
  const onLock = useCallback(async () => {
    if (!client || !businessId || !inspected?.tag) {
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    const saved = await setTagLock(client, inspected.tag.id, true);

    if (saved.error) {
      setError(t(tagDatabaseErrorKey(saved.code)));
      setBusy(false);
      return;
    }

    let physical = false;

    try {
      await lockTag({ alertMessage: t('tag.scanAlert') });
      physical = true;
    } catch (caught) {
      const code = caught instanceof TagError ? caught.code : 'unknown';

      // The device cannot lock the tag for good (iPhone), or the user gave
      // up: the lock of the database stays, the sticker is never written
      // again by the app.
      if (code === 'write_failed' || code === 'read_only') {
        setError(t(tagErrorKey(code)));
        setNotice(t('tag.lockedAppOnly'));
        setConfirmLock(false);
        setBusy(false);
        return;
      }
    }

    setInspected((previous) =>
      previous && previous.tag
        ? {
            ...previous,
            tag: { ...previous.tag, locked_at: new Date().toISOString() },
          }
        : previous,
    );
    setNotice(physical ? t('tag.lockedOk') : t('tag.lockedAppOnly'));
    setConfirmLock(false);
    setBusy(false);
  }, [businessId, client, inspected, t]);

  /** Takes the lock of the database off. */
  const onUnlock = useCallback(async () => {
    if (!client || !inspected?.tag) {
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    const saved = await setTagLock(client, inspected.tag.id, false);

    if (saved.error) {
      setError(t(tagDatabaseErrorKey(saved.code)));
      setBusy(false);
      return;
    }

    setInspected((previous) =>
      previous && previous.tag
        ? {
            ...previous,
            tag: { ...previous.tag, locked_at: null },
          }
        : previous,
    );
    setNotice(t('tag.unlockedOk'));
    setConfirmUnlock(false);
    setBusy(false);
  }, [client, inspected, t]);

  const tag = inspected?.tag ?? null;
  const locked = !!tag?.locked_at;
  const writable = inspected?.scan.isWritable;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('tag.inspectTitle')}</Text>
        <Text style={styles.hint}>{t('tag.inspectHint')}</Text>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        {busy ? (
          <PrimaryButton
            title={t('tag.cancelScan')}
            onPress={() => void cancelScan()}
            variant="secondary"
          />
        ) : (
          <PrimaryButton title={t('tag.inspectButton')} onPress={() => void onScan()} />
        )}

        {inspected ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('tag.uid')}</Text>
            <Text style={monoStyle}>{inspected.scan.uid}</Text>

            <Text style={styles.cardTitle}>{t('tag.content')}</Text>
            {inspected.scan.hasContent ? (
              <Text style={monoStyle}>{describeContent(inspected.scan)}</Text>
            ) : (
              <Text style={styles.cardBody}>{t('tag.readEmpty')}</Text>
            )}

            <Text style={styles.cardTitle}>{t('tag.capacity')}</Text>
            <Text style={styles.cardBody}>
              {inspected.scan.maxSize === null ? t('tag.unknown') : `${inspected.scan.maxSize} B`}
            </Text>

            <Text style={styles.cardTitle}>{t('tag.writable')}</Text>
            <Text style={styles.cardBody}>
              {writable === null
                ? t('tag.unknown')
                : writable
                  ? t('tag.writableYes')
                  : t('tag.writableNo')}
            </Text>

            <Text style={styles.cardTitle}>{t('tag.status')}</Text>
            <Text style={styles.cardBody}>
              {tag
                ? tag.status === 'assigned'
                  ? t('tag.statusAssigned')
                  : tag.status === 'retired'
                    ? t('tag.statusRetired')
                    : t('tag.statusEmpty')
                : t('tag.notInDatabase')}
            </Text>

            {tag?.variant_id ? (
              <>
                <Text style={styles.cardTitle}>{t('tag.linkedProduct')}</Text>
                <Text style={styles.cardBody}>
                  {inspected.productName ?? t('tag.unknownProduct')}
                </Text>
              </>
            ) : null}

            {inspected.lot ? (
              <>
                <Text style={styles.cardTitle}>{t('tag.batch')}</Text>
                <Text style={styles.cardBody}>
                  {inspected.lot}
                  {inspected.qty === null ? '' : ` · ${inspected.qty}`}
                </Text>
              </>
            ) : null}

            {tag?.tag_url ? (
              <>
                <Text style={styles.cardTitle}>{t('tag.tagUrl')}</Text>
                <Text style={monoStyle}>{tag.tag_url}</Text>
              </>
            ) : null}

            {tag ? (
              <>
                <Text style={styles.cardTitle}>{t('tag.lockState')}</Text>
                <Text style={styles.cardBody}>{locked ? t('tag.locked') : t('tag.notLocked')}</Text>
                {locked && tag.locked_at ? (
                  <Text style={styles.hint}>
                    {t('tag.lockedAt', { date: tag.locked_at.slice(0, 10) })}
                  </Text>
                ) : null}
              </>
            ) : null}
          </View>
        ) : null}

        {tag && !locked && !confirmLock ? (
          <>
            {inspected?.scan.canMakeReadOnly === false ? (
              <Text style={styles.hint}>{t('tag.physicalLockUnavailable')}</Text>
            ) : null}

            <PrimaryButton title={t('tag.lockButton')} onPress={() => setConfirmLock(true)} />

            {confirmLock ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('tag.lockTitle')}</Text>
                <Text style={styles.cardBody}>{t('tag.lockBody')}</Text>
                <PrimaryButton
                  title={t('tag.lockButton')}
                  onPress={() => void onLock()}
                  loading={busy}
                />
                <PrimaryButton
                  title={t('common.cancel')}
                  onPress={() => setConfirmLock(false)}
                  variant="secondary"
                />
              </View>
            ) : null}
          </>
        ) : null}

        {tag && locked && !confirmUnlock ? (
          <>
            <PrimaryButton
              title={t('tag.unlockButton')}
              onPress={() => setConfirmUnlock(true)}
              variant="secondary"
            />

            {confirmUnlock ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('tag.unlockTitle')}</Text>
                <Text style={styles.cardBody}>{t('tag.unlockBody')}</Text>
                <PrimaryButton
                  title={t('tag.unlockButton')}
                  onPress={() => void onUnlock()}
                  loading={busy}
                />
                <PrimaryButton
                  title={t('common.cancel')}
                  onPress={() => setConfirmUnlock(false)}
                  variant="secondary"
                />
              </View>
            ) : null}
          </>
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
