import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageSwitcher } from '@/i18n/components/LanguageSwitcher';
import { getMissingEnvKeys } from '@/lib/env';
import { colors, radius, spacing } from '@/lib/theme';

export default function HomeScreen() {
  const { t } = useTranslation();
  const missingEnvKeys = getMissingEnvKeys();

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{t('app.name')}</Text>
        <Text style={styles.tagline}>{t('app.tagline')}</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('home.phaseTitle')}</Text>
          <Text style={styles.cardBody}>{t('home.phaseBody')}</Text>
        </View>

        <Link href="/nfc-check" asChild>
          <Pressable style={styles.primaryButton} accessibilityRole="link">
            <Text style={styles.primaryButtonText}>{t('home.openNfcCheck')}</Text>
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
});
