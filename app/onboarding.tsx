import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBusiness } from '@/features/business/BusinessProvider';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { LanguageSwitcher } from '@/i18n/components/LanguageSwitcher';
import { colors, radius, spacing } from '@/lib/theme';

/**
 * Business creation.
 *
 * A signed in user without a business lands here. A user who already owns a
 * business can also come back here to switch business or to create another one.
 */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signOut } = useAuth();
  const { businesses, currentBusiness, loading, error, createBusiness, selectBusiness } =
    useBusiness();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);

  // The business picked on this screen wins, otherwise the one of the provider.
  const selectedId = chosenId ?? currentBusiness?.id ?? null;

  const onSelect = async (id: string) => {
    setChosenId(id);
    await selectBusiness(id);
  };

  const onCreate = async () => {
    setBusy(true);
    setFormError(null);

    const result = await createBusiness({ name, slug });

    setBusy(false);

    if (result.error) {
      if (result.error === 'notConfigured') {
        setFormError(t('onboarding.notConfigured'));
      } else if (result.error === 'emptyName') {
        setFormError(t('onboarding.emptyName'));
      } else {
        setFormError(t('onboarding.createError'));
      }
      return;
    }

    setName('');
    setSlug('');
    router.replace('/home');
  };

  const onSignOut = async () => {
    await signOut();
    router.replace('/sign-in');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>{t('onboarding.title')}</Text>
          <Text style={styles.subtitle}>{t('onboarding.subtitle')}</Text>
        </View>

        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {t('onboarding.loadError')}
          </Text>
        ) : null}

        {businesses.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('onboarding.yourBusinesses')}</Text>

            {businesses.map((business) => {
              const isSelected = business.id === selectedId;

              return (
                <Pressable
                  key={business.id}
                  onPress={() => void onSelect(business.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  style={[styles.businessRow, isSelected && styles.businessRowSelected]}
                >
                  <View style={styles.businessText}>
                    <Text style={styles.businessName}>{business.name}</Text>
                    {business.slug ? (
                      <Text style={styles.businessSlug}>{business.slug}</Text>
                    ) : null}
                  </View>
                  {isSelected ? (
                    <Text style={styles.selectedLabel}>{t('onboarding.selected')}</Text>
                  ) : null}
                </Pressable>
              );
            })}

            <PrimaryButton
              title={t('onboarding.continueButton')}
              onPress={() => router.replace('/home')}
              disabled={!selectedId}
            />
          </View>
        ) : (
          <Text style={styles.emptyText}>{t('onboarding.noBusinesses')}</Text>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('onboarding.createButton')}</Text>

          <TextField
            label={t('onboarding.nameLabel')}
            value={name}
            onChangeText={setName}
            placeholder={t('onboarding.namePlaceholder')}
            textContentType="organizationName"
            autoComplete="organization"
          />

          <TextField
            label={t('onboarding.slugLabel')}
            value={slug}
            onChangeText={setSlug}
            placeholder={t('onboarding.slugPlaceholder')}
            hint={t('onboarding.slugHint')}
          />

          {formError ? (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {formError}
            </Text>
          ) : null}

          <PrimaryButton
            title={t('onboarding.createButton')}
            onPress={() => void onCreate()}
            loading={busy}
            disabled={loading}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('language.label')}</Text>
          <LanguageSwitcher />
        </View>

        <PrimaryButton
          title={t('common.signOut')}
          onPress={() => void onSignOut()}
          variant="secondary"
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
    gap: spacing.lg,
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 21,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  businessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  businessRowSelected: {
    borderColor: colors.primary,
  },
  businessText: {
    flexShrink: 1,
    gap: 2,
  },
  businessName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  businessSlug: {
    color: colors.textMuted,
    fontSize: 12,
  },
  selectedLabel: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
});
