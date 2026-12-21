import 'i18next';

import type { Translation } from './locales/en';

/** Translation resources per language, as consumed by i18next. */
export type Resources = {
  en: { translation: Translation };
  fr: { translation: Translation };
  ar: { translation: Translation };
};

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: Resources;
  }
}
