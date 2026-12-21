/**
 * English is the source of truth for the shape of the translation resources.
 * French and Arabic must provide exactly the same keys.
 */
const en = {
  app: {
    name: 'MawjaFlow',
    tagline: 'NFC stock management for small businesses',
  },
  home: {
    phaseTitle: 'Phase 0 — project skeleton',
    phaseBody:
      'The app boots, the folder structure is in place and i18n is wired. No business features yet.',
    openNfcCheck: 'Check NFC support',
  },
  nfc: {
    title: 'NFC support',
    subtitle: 'Reads the NFC capability of this device.',
    checking: 'Checking NFC…',
    supported: 'NFC is supported and enabled',
    unsupported: 'This device has no NFC hardware',
    disabled: 'NFC hardware found, but NFC is turned off',
    error: 'Could not read the NFC status',
    checkAgain: 'Check again',
    androidNote: 'On Android, switch NFC on from the quick settings if it is disabled.',
    iosNote: 'On iPhone, NFC works in the background; writing a tag needs an active session.',
    devBuildNote:
      'react-native-nfc-manager is native code: use a development build, Expo Go will not work.',
    tagPayloadTitle: 'Sticker payload',
    tagPayloadBody:
      'Only a short id is written on the sticker. All product data stays in the database.',
  },
  env: {
    title: 'Environment',
    configured: 'Supabase is configured',
    missing: 'Supabase is not configured yet',
    missingKeys: 'Missing keys: {{keys}}',
    hint: 'Copy .env.example to .env, then restart the dev server.',
  },
  language: {
    label: 'Language',
  },
  common: {
    retry: 'Retry',
    ok: 'OK',
  },
};

export type Translation = typeof en;

export default en;
