import { Link, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { useBusiness } from '@/features/business/BusinessProvider';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { LanguageSwitcher } from '@/i18n/components/LanguageSwitcher';
import { getMissingEnvKeys } from '@/lib/env';
import { colors, radius, spacing } from '@/lib/theme';

/** Home of a signed in user who already has a business. */
export default function HomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { currentBusiness, currentRole } = useBusiness();

  const missingEnvKeys = getMissingEnvKeys();

  const onSignOut = async () => {
    await signOut();
    router.replace('/sign-in');
  };

  const roleLabel =
    currentRole === 'owner'
      ? t('home.roleOwner')
      : currentRole === 'staff'
        ? t('home.roleStaff')
        : '—';

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('app.name')}</Text>
        <Text style={styles.tagline}>{t('app.tagline')}</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('home.business')}</Text>
          <Text style={styles.businessName}>{currentBusiness?.name ?? '—'}</Text>
          {currentBusiness?.slug ? (
            <Text style={styles.cardBody}>{currentBusiness.slug}</Text>
          ) : null}
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('home.role')}</Text>
            <Text style={styles.metaValue}>{roleLabel}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('home.signedInAs')}</Text>
            <Text style={styles.metaValue}>{user?.email ?? '—'}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('home.welcomeTitle')}</Text>
          <Text style={styles.cardBody}>{t('home.welcomeBody')}</Text>
        </View>

        <Link href="/nfc-check" asChild>
          <Pressable style={styles.primaryButton} accessibilityRole="link">
            <Text style={styles.primaryButtonText}>{t('home.openNfcCheck')}</Text>
          </Pressable>
        </Link>

        <Link href="/products" asChild>
          <Pressable style={styles.secondaryButton} accessibilityRole="link">
            <Text style={styles.secondaryButtonText}>{t('home.openProducts')}</Text>
          </Pressable>
        </Link>

        <Link href="/import" asChild>
          <Pressable style={styles.secondaryButton} accessibilityRole="link">
            <Text style={styles.secondaryButtonText}>{t('home.openImport')}</Text>
          </Pressable>
        </Link>

        <Link href="/tag/index" asChild>
          <Pressable style={styles.secondaryButton} accessibilityRole="link">
            <Text style={styles.secondaryButtonText}>{t('home.openTag')}</Text>
          </Pressable>
        </Link>

        <Link href="/tag/inspect" asChild>
          <Pressable style={styles.secondaryButton} accessibilityRole="link">
            <Text style={styles.secondaryButtonText}>{t('home.openInspectTag')}</Text>
          </Pressable>
        </Link>

        <Link href="/onboarding" asChild>
          <Pressable style={styles.secondaryButton} accessibilityRole="link">
            <Text style={styles.secondaryButtonText}>{t('onboarding.title')}</Text>
          </Pressable>
        </Link>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('language.label')}</Text>
          <LanguageSwitcher />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('env.title')}</Text>
          {missingEnvKeys.length === 0 ? (
            <Text style={[styles.cardBody, styles.successText]}>{t('env.configured')}</Text>
          ) : (
            <>
              <Text style={[styles.cardBody, styles.warningText]}>{t('env.missing')}</Text>
              <Text style={styles.cardBody}>
                {t('env.missingKeys', { keys: missingEnvKeys.join(', ') })}
              </Text>
              <Text style={styles.hint}>{t('env.hint')}</Text>
            </>
          )}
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
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  tagline: {
    color: colors.textMuted,
    fontSize: 15,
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
  businessName: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metaLabel: {
    color: colors.textMuted,
    fontSize: 13,
  },
  metaValue: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'end',
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  successText: {
    color: colors.success,
  },
  warningText: {
    color: colors.warning,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
});
