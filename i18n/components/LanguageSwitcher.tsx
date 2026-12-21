import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  applyLayoutDirection,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '@/i18n/languages';
import { storeLanguage } from '@/i18n/storage';
import { reloadApp } from '@/lib/app-reload';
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

    // Store the choice first: the app language decides the direction after the reload.
    await storeLanguage(language);
    void i18n.changeLanguage(language);

    // React Native applies a new direction on the next reload, the app language decides it.
    if (applyLayoutDirection(language)) {
      await reloadApp();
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
