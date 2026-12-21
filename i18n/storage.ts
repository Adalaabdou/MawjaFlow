import AsyncStorage from '@react-native-async-storage/async-storage';

import { SUPPORTED_LANGUAGES, type SupportedLanguage } from './languages';

const LANGUAGE_KEY = 'mawjaflow.language';

/**
 * Reads the language the user picked inside the app.
 *
 * The app language is the only source of truth for the layout direction, so it has to
 * survive a restart. Without this the app would fall back to the device language and an
 * Arabic system would silently put the app back into RTL.
 */
export async function loadStoredLanguage(): Promise<SupportedLanguage | null> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (stored && (SUPPORTED_LANGUAGES as readonly string[]).includes(stored)) {
      return stored as SupportedLanguage;
    }
  } catch {
    // Storage is unavailable: fall back to the device language.
  }
  return null;
}

/** Stores the language the user picked inside the app. */
export async function storeLanguage(language: SupportedLanguage): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // A failed write only means the next start falls back to the device language.
  }
}
