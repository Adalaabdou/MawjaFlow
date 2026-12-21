import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { detectDeviceLanguage } from './languages';
import ar from './locales/ar';
import en from './locales/en';
import fr from './locales/fr';

export * from './languages';

export const resources = {
  en: { translation: en },
  fr: { translation: fr },
  ar: { translation: ar },
};

/** Own instance, so the app never depends on the global i18next singleton. */
const i18n = createInstance();

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources,
    lng: detectDeviceLanguage(),
    fallbackLng: 'en',
    interpolation: {
      // React escapes for us, interpolation must not escape a second time.
      escapeValue: false,
    },
  });
}

export default i18n;
