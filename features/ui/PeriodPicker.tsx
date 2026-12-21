import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { TextField } from '@/features/ui/TextField';
import { colors, spacing } from '@/lib/theme';

interface Props {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
  /** The reason the period is refused, when it is. */
  error?: string | null;
}

/** The first day and the last day of a period. */
export function PeriodPicker({ from, to, onChange, error }: Props) {
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <TextField
        label={t('analytics.from')}
        value={from}
        onChangeText={(value) => onChange({ from: value, to })}
        hint={t('analytics.dateHint')}
        error={error}
      />

      <TextField
        label={t('analytics.to')}
        value={to}
        onChangeText={(value) => onChange({ from, to: value })}
        hint={t('analytics.dateHint')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
  },
});
