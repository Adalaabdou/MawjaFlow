import * as Localization from 'expo-localization';
import { I18nManager } from 'react-native';

export const SUPPORTED_LANGUAGES = ['en', 'fr', 'ar'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** Languages that must be rendered right-to-left. */
export const RTL_LANGUAGES: readonly SupportedLanguage[] = ['ar'];

export function isRtlLanguage(language: string): boolean {
  return (RTL_LANGUAGES as readonly string[]).includes(language);
}

/** Device language when we ship it, English otherwise. */
export function detectDeviceLanguage(): SupportedLanguage {
  try {
    const deviceLanguage = Localization.getLocales()?.[0]?.languageCode;
    if (deviceLanguage && (SUPPORTED_LANGUAGES as readonly string[]).includes(deviceLanguage)) {
      return deviceLanguage as SupportedLanguage;
    }
  } catch {
    // expo-localization is not available on every platform (web): fall back to English.
  }
  return 'en';
}

/**
 * Aligns the native layout direction with the language.
 *
 * Flipping between LTR and RTL only applies after a reload of the JS runtime,
 * so the caller decides when to trigger it (see LanguageSwitcher).
 */
export function applyLayoutDirection(language: SupportedLanguage): void {
  if (I18nManager.isRTL !== isRtlLanguage(language)) {
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(isRtlLanguage(language));
  }
}
