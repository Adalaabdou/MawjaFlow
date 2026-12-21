import * as Updates from 'expo-updates';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  applyLayoutDirection,
  isRtlLanguage,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/i18n/languages';
import { colors, radius, spacing } from '@/lib/theme';

/** Endonyms: a language is always written in its own language. */
const LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  fr: 'Français',
  ar: 'العربية',
};

export function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const select = async (language: SupportedLanguage) => {
    if (i18n.language === language) {
      return;
    }

    // The native layout direction only changes after a reload of the JS runtime.
    const needsReload = I18nManager.isRTL !== isRtlLanguage(language);

    void i18n.changeLanguage(language);
    applyLayoutDirection(language);

    if (needsReload) {
      try {
        await Updates.reloadAsync();
      } catch {
        // No update runtime available (web): the user reloads the app manually.
      }
    }
  };

  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {SUPPORTED_LANGUAGES.map((language) => {
        const isActive = i18n.language === language;

        return (
          <Pressable
            key={language}
            onPress={() => void select(language)}
            accessibilityRole="radio"
            accessibilityState={{ selected: isActive }}
            style={[styles.option, isActive && styles.optionActive]}
          >
            <Text style={[styles.optionText, isActive && styles.optionTextActive]}>
              {LABELS[language]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  option: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  optionText: {
    color: colors.text,
    fontSize: 14,
  },
  optionTextActive: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
});
