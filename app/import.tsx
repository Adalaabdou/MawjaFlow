import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBusiness } from '@/features/business/BusinessProvider';
import { importErrorKey, reviewReasonKey } from '@/features/import/errorKeys';
import {
  callImportFunction,
  confirmDomain,
  fetchDomain,
  fetchImportJob,
} from '@/features/import/importApi';
import type { ImportResult, ImportStage, ReviewProduct } from '@/features/import/types';
import {
  createProduct,
  fetchCatalogue,
  updateProduct,
  saveVariants,
} from '@/features/products/queries';
import { friendlyError } from '@/features/ui/errorMessage';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { matchImportedProducts } from '@/lib/product-match';
import { useSupabaseClient } from '@/lib/supabase';
import { colors, radius, spacing } from '@/lib/theme';

type Step = 'input' | 'running' | 'review';

/** The domain as the user types it, without the scheme and without the path. */
function cleanDomain(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/\/.*$/, '')
    .trim();
}

export default function ImportScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const client = useSupabaseClient();
  const { currentBusiness } = useBusiness();

  const [domain, setDomain] = useState('');
  const [ownership, setOwnership] = useState(false);
  const [step, setStep] = useState<Step>('input');
  const [stage, setStage] = useState<ImportStage>('detecting');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [review, setReview] = useState<ReviewProduct[]>([]);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const businessId = currentBusiness?.id ?? null;

  // The website that is already confirmed for the business.
  useEffect(() => {
    if (!client || !businessId) {
      return;
    }

    void (async () => {
      const current = await fetchDomain(client, businessId);

      if (current.domain) {
        setDomain(current.domain);
        setOwnership(true);
      }
    })();
  }, [client, businessId]);

  const onStart = useCallback(async () => {
    if (!client || !businessId) {
      return;
    }

    const target = cleanDomain(domain);

    if (target === '') {
      setError(t('import.errors.invalid_domain'));
      return;
    }

    if (!ownership) {
      setError(t('import.ownershipLabel'));
      return;
    }

    setError(null);
    setBusy(true);
    setStep('running');
    setStage('detecting');

    // The confirmation is stored with the business. Only an owner can do it:
    // the database refuses the update for the other members.
    const current = await fetchDomain(client, businessId);

    if (current.domain !== target || !current.confirmedAt) {
      const confirmation = await confirmDomain(client, businessId, target);

      if (confirmation.error) {
        setBusy(false);
        setStep('input');
        setError(t('import.errors.domain_not_confirmed'));
        return;
      }
    }

    const requestId = randomUUID();

    // The progress is read from the job while the function is working.
    const timer = setInterval(() => {
      void (async () => {
        const job = await fetchImportJob(client, requestId);

        if (job) {
          setStage(job.stage);
        }
      })();
    }, 1_500);

    const call = await callImportFunction(client, { domain: target, requestId, businessId });

    clearInterval(timer);
    setBusy(false);

    if (!call.ok || !call.result) {
      setStep('input');
      setError(t(importErrorKey(call.error?.code)));
      return;
    }

    setResult(call.result);

    // The catalogue is read to know which products already exist.
    const { catalogue } = await fetchCatalogue(client, businessId);
    const matches = matchImportedProducts(
      call.result.products.map((product) => ({
        name: product.name,
        skus: product.variants.map((variant) => variant.sku).filter((sku): sku is string => !!sku),
      })),
      catalogue.products,
      catalogue.variants,
    );

    setReview(
      call.result.products.map((product, index) => {
        const match = matches[index];

        return {
          ...product,
          key: `${index}-${product.source_id ?? product.name}`,
          // The same SKU is the same product: the existing one is updated. A
          // product with the same name but another SKU is skipped, the user
          // can change the decision.
          action: match?.kind === 'sku' ? 'merge' : match ? 'skip' : 'keep',
          mergeProductId: match?.productId ?? null,
          selected: true,
        };
      }),
    );

    setStep('review');
  }, [businessId, client, domain, ownership, t]);

  const updateRow = (key: string, values: Partial<ReviewProduct>) => {
    setReview((previous) => previous.map((row) => (row.key === key ? { ...row, ...values } : row)));
  };

  const onSave = useCallback(async () => {
    if (!client || !businessId || !result) {
      return;
    }

    setSaving(true);
    setError(null);

    const { catalogue } = await fetchCatalogue(client, businessId);
    let saved = 0;

    // The first failure stops the loop: the counter of the job has to be the
    // number of products that were really written.
    let failure: string | null = null;

    for (const row of review) {
      if (!row.selected || row.action === 'skip') {
        continue;
      }

      const productValues = {
        name: row.name,
        category: row.category,
        description: row.description,
        imageUrl: row.image_url,
        sourceDomain: result.business ? domain.trim() : null,
        sourceUrl: row.source_url,
        externalRef: row.source_id,
      };

      if (row.action === 'merge' && row.mergeProductId) {
        const target = row.mergeProductId;

        const updated = await updateProduct(client, target, productValues);

        if (updated.error) {
          failure = friendlyError(updated.error, t);
          break;
        }

        // The variants that already exist are updated, the others are added.
        const variants = row.variants.map((variant) => {
          const existing = catalogue.variants.find(
            (candidate) =>
              candidate.product_id === target &&
              !!variant.sku &&
              candidate.sku?.trim().toLowerCase() === variant.sku.trim().toLowerCase(),
          );

          return { ...variant, id: existing?.id };
        });

        const written = await saveVariants(client, businessId, target, variants);

        if (written.error) {
          failure = friendlyError(written.error, t);
          break;
        }

        saved += 1;
        continue;
      }

      const created = await createProduct(client, businessId, productValues, row.variants);

      if (created.productId) {
        saved += 1;
      } else if (created.code === '23505') {
        failure = t('products.skuDuplicate');
        break;
      } else {
        failure = t('products.loadError');
        break;
      }
    }

    await client.from('import_jobs').update({ products_saved: saved }).eq('id', result.job_id);

    setSaving(false);

    if (failure) {
      // The screen stays here: the products that were written are saved, and
      // the shopkeeper sees what went wrong.
      setError(failure);
      return;
    }

    if (saved > 0) {
      router.replace('/products');
    }
  }, [client, businessId, domain, result, review, router, t]);

  if (!currentBusiness) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.content}>
          <Text style={styles.error}>{t('import.errors.forbidden')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{t('import.title')}</Text>

        {step === 'input' ? (
          <>
            <TextField
              label={t('import.domainLabel')}
              value={domain}
              onChangeText={setDomain}
              placeholder={t('import.domainPlaceholder')}
              keyboardType="url"
              autoCapitalize="none"
              hint={t('import.domainHint')}
            />

            <Pressable
              onPress={() => setOwnership((previous) => !previous)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: ownership }}
              style={styles.checkboxRow}
            >
              <View style={[styles.checkbox, ownership && styles.checkboxChecked]}>
                {ownership ? <Text style={styles.checkboxMark}>✓</Text> : null}
              </View>
              <View style={styles.checkboxText}>
                <Text style={styles.checkboxLabel}>{t('import.ownershipLabel')}</Text>
                <Text style={styles.hint}>{t('import.ownershipHint')}</Text>
              </View>
            </Pressable>

            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}

            <PrimaryButton
              title={t('import.start')}
              onPress={() => void onStart()}
              loading={busy}
            />
          </>
        ) : null}

        {step === 'running' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {stage === 'detecting'
                ? t('import.detecting')
                : stage === 'fetching'
                  ? t('import.fetching')
                  : t('import.normalizing')}
            </Text>
            <Text style={styles.cardBody}>{cleanDomain(domain)}</Text>
          </View>
        ) : null}

        {step === 'review' && result ? (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t('import.reviewTitle')}</Text>
              <Text style={styles.cardBody}>
                {t('import.reviewCount', { count: result.products.length })} ·{' '}
                {t(`import.platform.${result.platform}`)}
              </Text>
              {result.truncated ? (
                <Text style={styles.warning}>{t('import.truncated')}</Text>
              ) : null}
            </View>

            {result.products.length === 0 ? (
              <>
                <Text style={styles.cardBody}>{t('import.noProducts')}</Text>
                <Text style={styles.hint}>{t('import.noProductsHint')}</Text>
                <PrimaryButton
                  title={t('import.addManually')}
                  onPress={() => router.push('/product/new')}
                  variant="secondary"
                />
              </>
            ) : (
              <>
                <View style={styles.bulkRow}>
                  <Pressable
                    onPress={() =>
                      setReview((rows) => rows.map((row) => ({ ...row, selected: true })))
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.link}>{t('import.selectAll')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setReview((rows) => rows.map((row) => ({ ...row, selected: false })))
                    }
                    accessibilityRole="button"
                  >
                    <Text style={styles.link}>{t('import.deselectAll')}</Text>
                  </Pressable>
                </View>

                {review.map((row) => (
                  <View key={row.key} style={styles.card}>
                    <Pressable
                      onPress={() =>
                        setExpandedKey((previous) => (previous === row.key ? null : row.key))
                      }
                      accessibilityRole="button"
                      style={styles.rowHeader}
                    >
                      <Pressable
                        onPress={() => updateRow(row.key, { selected: !row.selected })}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: row.selected }}
                        accessibilityLabel={row.name}
                        // The mark is 24 points wide: the touch area is widened
                        // so that the target reaches 44 points.
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        style={[styles.checkbox, row.selected && styles.checkboxChecked]}
                      >
                        {row.selected ? <Text style={styles.checkboxMark}>✓</Text> : null}
                      </Pressable>
                      <Text style={styles.rowTitle}>{row.name}</Text>
                    </Pressable>

                    {row.needs_review ? (
                      <Text style={styles.warning}>
                        {t('import.needsReview')}:{' '}
                        {row.review_reasons.map((reason) => t(reviewReasonKey(reason))).join(' · ')}
                      </Text>
                    ) : null}

                    {row.action !== 'keep' ? (
                      <Text style={styles.hint}>
                        {t('import.duplicate')}
                        {row.action === 'merge'
                          ? ` · ${t('import.actionMerge')}`
                          : ` · ${t('import.actionSkip')}`}
                      </Text>
                    ) : null}

                    {expandedKey === row.key ? (
                      <>
                        <TextField
                          label={t('products.name')}
                          value={row.name}
                          onChangeText={(value) => updateRow(row.key, { name: value })}
                        />
                        <TextField
                          label={t('products.category')}
                          value={row.category ?? ''}
                          onChangeText={(value) => updateRow(row.key, { category: value })}
                        />
                        <TextField
                          label={t('products.description')}
                          value={row.description ?? ''}
                          onChangeText={(value) => updateRow(row.key, { description: value })}
                          multiline
                        />
                        <TextField
                          label={t('products.sku')}
                          value={row.variants[0]?.sku ?? ''}
                          onChangeText={(value) =>
                            updateRow(row.key, {
                              variants: row.variants.map((variant, index) =>
                                index === 0 ? { ...variant, sku: value } : variant,
                              ),
                            })
                          }
                        />
                        <TextField
                          label={t('products.price')}
                          value={
                            row.variants[0]?.price === null || row.variants[0] === undefined
                              ? ''
                              : String(row.variants[0].price)
                          }
                          onChangeText={(value) =>
                            updateRow(row.key, {
                              variants: row.variants.map((variant, index) =>
                                index === 0
                                  ? {
                                      ...variant,
                                      price: Number.parseFloat(value.replace(',', '.')) || null,
                                    }
                                  : variant,
                              ),
                            })
                          }
                          keyboardType="decimal-pad"
                        />
                        {row.image_url ? (
                          <Text
                            style={styles.hint}
                          >{`${t('products.imageUrl')}: ${row.image_url}`}</Text>
                        ) : null}

                        <View style={styles.actionRow}>
                          {(['skip', 'merge', 'keep'] as const).map((action) => (
                            <Pressable
                              key={action}
                              onPress={() => updateRow(row.key, { action })}
                              accessibilityRole="radio"
                              accessibilityState={{ selected: row.action === action }}
                              style={[styles.action, row.action === action && styles.actionActive]}
                            >
                              <Text
                                style={[
                                  styles.actionText,
                                  row.action === action && styles.actionTextActive,
                                ]}
                              >
                                {t(
                                  `import.action${action === 'keep' ? 'KeepBoth' : action === 'merge' ? 'Merge' : 'Skip'}`,
                                )}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </>
                    ) : null}
                  </View>
                ))}

                {error ? (
                  <Text style={styles.error} accessibilityLiveRegion="polite">
                    {error}
                  </Text>
                ) : null}

                <PrimaryButton
                  title={t('import.saveSelected')}
                  onPress={() => void onSave()}
                  loading={saving}
                />
                <PrimaryButton
                  title={t('import.startOver')}
                  onPress={() => {
                    setResult(null);
                    setReview([]);
                    setStep('input');
                  }}
                  variant="secondary"
                />
              </>
            )}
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
    gap: spacing.lg,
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
    gap: spacing.sm,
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
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  warning: {
    color: colors.warning,
    fontSize: 13,
    lineHeight: 18,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkboxMark: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  checkboxText: {
    flex: 1,
    gap: 2,
  },
  checkboxLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  bulkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  link: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  action: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  actionText: {
    color: colors.text,
    fontSize: 13,
  },
  actionTextActive: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
});
