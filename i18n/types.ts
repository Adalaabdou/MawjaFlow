import 'i18next';

import type { Translation } from './locales/en';

/**
 * The shape of the translation resources of i18next.
 *
 * i18next types the resources by namespace: the keys of the `translation`
 * namespace are the keys of the English file, which is the source of truth.
 * French and Arabic are typed as `Translation` too, so they have to provide
 * exactly the same keys.
 */
export type Resources = {
  translation: Translation;
};

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: Resources;
  }
}
