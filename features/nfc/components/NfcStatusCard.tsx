import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/lib/theme';

import type { NfcSupportState, NfcSupportStatus } from '../useNfcSupport';

const STATUS_COLOR: Record<NfcSupportStatus, string> = {
  idle: colors.textMuted,
  checking: colors.textMuted,
  supported: colors.success,
  unsupported: colors.danger,
  disabled: colors.warning,
  error: colors.danger,
};

interface Props {
  state: NfcSupportState;
  onRetry: () => void;
}

export function NfcStatusCard({ state, onRetry }: Props) {
  const { t } = useTranslation();

  const label = (() => {
    switch (state.status) {
      case 'supported':
        return t('nfc.supported');
      case 'unsupported':
        return t('nfc.unsupported');
      case 'disabled':
        return t('nfc.disabled');
      case 'error':
        return t('nfc.error');
      default:
        return t('nfc.checking');
    }
  })();

  return (
    <View style={styles.card}>
      <View style={styles.statusRow}>
        {state.status === 'checking' ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View style={[styles.dot, { backgroundColor: STATUS_COLOR[state.status] }]} />
        )}
        <Text style={styles.label}>{label}</Text>
      </View>

      {state.error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {t('nfc.errorDetail')}
        </Text>
      ) : null}

      <Pressable
        onPress={onRetry}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={t('nfc.checkAgain')}
      >
        <Text style={styles.buttonText}>{t('nfc.checkAgain')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  label: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
  button: {
    alignSelf: 'flex-start',
    // The target of a button has to be at least 44 points high.
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
});
