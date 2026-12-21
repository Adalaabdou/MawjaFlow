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
 * React Native resolves the direction on Android as:
 *
 *   isRTL = supportsRtl && (forceRTL || (allowRTL && deviceLocaleIsRTL))
 *
 * There is no "force LTR" flag: `forceRTL(false)` alone still lets an RTL system locale win.
 * To make the direction follow the app language, an LTR language has to opt out of RTL
 * entirely (`allowRTL(false)`), while Arabic forces RTL (`allowRTL(true)` + `forceRTL(true)`).
 * Both flags are persisted by React Native in SharedPreferences, so they survive the reload.
 *
 * Flipping between LTR and RTL needs a reload of the JS runtime, the caller decides when to
 * trigger it (see LanguageSwitcher).
 *
 * @returns true when the direction changed and the app has to be reloaded.
 */
export function applyLayoutDirection(language: SupportedLanguage): boolean {
  const shouldBeRtl = isRtlLanguage(language);

  if (I18nManager.isRTL === shouldBeRtl) {
    return false;
  }

  I18nManager.allowRTL(shouldBeRtl);
  I18nManager.forceRTL(shouldBeRtl);
  return true;
}
