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
    title: 'Home',
    welcomeTitle: 'Your business is ready',
    welcomeBody:
      'The catalogue, the batches and the stickers come in the next phases. For now this screen shows the business you are working in.',
    business: 'Business',
    signedInAs: 'Signed in as',
    role: 'Role',
    roleOwner: 'Owner',
    roleStaff: 'Staff',
    openNfcCheck: 'Check NFC support',
  },
  onboarding: {
    title: 'Your business',
    subtitle: 'Create the business that will hold your products, your stock and your stickers.',
    nameLabel: 'Business name',
    namePlaceholder: 'Épicerie Le Palmier',
    slugLabel: 'Short identifier (optional)',
    slugPlaceholder: 'epicerie-le-palmier',
    slugHint: 'Used in the sticker links. Lowercase letters, digits and dashes only.',
    createButton: 'Create the business',
    yourBusinesses: 'Your businesses',
    noBusinesses: 'No business yet.',
    continueButton: 'Continue',
    select: 'Select',
    selected: 'Selected',
    emptyName: 'Please enter a business name.',
    createError: 'The business could not be created.',
    loadError: 'The businesses could not be loaded.',
    notConfigured: 'Supabase is not configured. Check your .env file.',
  },
  auth: {
    signIn: 'Sign in',
    signUp: 'Sign up',
    email: 'Email',
    password: 'Password',
    signInSubtitle: 'Sign in to manage your stock.',
    signUpTitle: 'Create an account',
    signUpSubtitle: 'A few details and your business is ready.',
    noAccount: 'No account yet? Create one',
    hasAccount: 'Already have an account? Sign in',
    checkEmailTitle: 'Check your inbox',
    checkEmailBody: 'We sent you a confirmation link. Open it to activate your account.',
    errors: {
      invalidCredentials: 'Wrong email or password.',
      emailNotConfirmed: 'This email is not confirmed yet.',
      emailTaken: 'This email is already registered.',
      tooManyAttempts: 'Too many attempts. Please wait a moment.',
      weakPassword: 'The password is too weak (6 characters minimum).',
      unknown: 'Something went wrong. Please try again.',
      notConfigured: 'Supabase is not configured. Check your .env file.',
    },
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
    loading: 'Loading…',
    signOut: 'Sign out',
  },
};

export type Translation = typeof en;

export default en;
