import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth, type AuthErrorCode } from '@/features/auth/AuthProvider';
import { LanguageSwitcher } from '@/i18n/components/LanguageSwitcher';
import { PrimaryButton } from '@/features/ui/PrimaryButton';
import { TextField } from '@/features/ui/TextField';
import { colors, radius, spacing } from '@/lib/theme';

export default function SignInScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { signIn, configError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<AuthErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    setBusy(true);
    setError(null);

    const result = await signIn(email, password);
    setBusy(false);

    if (result) {
      setError(result);
      return;
    }

    // The entry screen decides where to go next (business creation or home).
    router.replace('/');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>{t('app.name')}</Text>
            <Text style={styles.subtitle}>{t('auth.signInSubtitle')}</Text>
          </View>

          {configError ? (
            <Text style={styles.configError}>{t('auth.errors.notConfigured')}</Text>
          ) : null}

          <TextField
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            placeholder="owner@example.com"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
          />

          <TextField
            label={t('auth.password')}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            textContentType="password"
            autoComplete="current-password"
            error={error && error !== 'notConfigured' ? t(`auth.errors.${error}`) : null}
          />

          <PrimaryButton title={t('auth.signIn')} onPress={() => void onSubmit()} loading={busy} />

          <Link href="/sign-up" asChild>
            <Text style={styles.link}>{t('auth.noAccount')}</Text>
          </Link>

          <View style={styles.languageCard}>
            <Text style={styles.languageLabel}>{t('language.label')}</Text>
            <LanguageSwitcher />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    flexGrow: 1,
  },
  header: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
  },
  configError: {
    color: colors.danger,
    fontSize: 13,
  },
  link: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  languageCard: {
    marginTop: 'auto',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  languageLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
});
