import { useTranslation } from 'react-i18next';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NfcStatusCard } from '@/features/nfc/components/NfcStatusCard';
import { useNfcSupport } from '@/features/nfc/useNfcSupport';
import { env } from '@/lib/env';
import { colors, radius, spacing } from '@/lib/theme';

export default function NfcCheckScreen() {
  const { t } = useTranslation();
  const { state, check } = useNfcSupport();

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>{t('nfc.subtitle')}</Text>

        <NfcStatusCard state={state} onRetry={check} />

        {Platform.OS === 'android' ? <Text style={styles.note}>{t('nfc.androidNote')}</Text> : null}
        {Platform.OS === 'ios' ? <Text style={styles.note}>{t('nfc.iosNote')}</Text> : null}
        <Text style={styles.note}>{t('nfc.devBuildNote')}</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t('nfc.tagPayloadTitle')}</Text>
          <Text style={styles.cardBody}>{t('nfc.tagPayloadBody')}</Text>
          <Text style={styles.code}>{`${env.appUrl}/t/9F3A2B7C`}</Text>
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
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
  },
  note: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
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
  code: {
    color: colors.primary,
    fontSize: 13,
    fontFamily: 'monospace',
  },
});
