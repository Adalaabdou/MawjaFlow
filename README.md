# MawjaFlow

Multi-tenant stock management for small businesses in Tunisia, built around NFC stickers on products.

**Status: Phase 0 — project skeleton.** The app boots, the navigation, i18n (ar/fr/en with RTL) and the
NFC hardware check are in place. No business feature is built yet.

## Tech stack

| Layer   | Choice                                                                 |
| ------- | ---------------------------------------------------------------------- |
| Mobile  | Expo (SDK 58) + React Native + TypeScript, **development build**       |
| NFC     | `react-native-nfc-manager` (Android + iOS) with its Expo config plugin |
| Backend | Supabase (Postgres, Auth, Row Level Security, Edge Functions)          |
| Routing | `expo-router` (`app/` directory)                                       |
| i18n    | `i18next` + `react-i18next` + `expo-localization`, RTL for Arabic      |
| Styling | React Native `StyleSheet` with logical (`start`/`end`) properties      |

## Prerequisites

- Node.js 20+ and npm
- A physical Android phone (NFC) or iPhone (iOS 13+) for the NFC check
- Android Studio (Android SDK) and/or Xcode for a **local** development build, **or** an
  [Expo](https://expo.dev) account for EAS cloud builds
- A Supabase project (only the URL and the anon key are needed for Phase 0)

> Expo Go does **not** work: `react-native-nfc-manager` is native code, so a development build is required.

## Setup

```bash
npm install
cp .env.example .env    # Windows: copy .env.example .env
```

Fill in `.env`:

| Key                             | Required | What it is                                                                |
| ------------------------------- | -------- | ------------------------------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`      | yes      | Project URL — Supabase → Project Settings → API                           |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | yes      | Public anon key. Safe in the app: Row Level Security protects the data    |
| `EXPO_PUBLIC_APP_URL`           | no       | Public base URL written on the stickers (default `https://mawjaflow.app`) |

Never put the Supabase `service_role` key in `.env` — it must not ship inside the app bundle.
Secrets live in Supabase Edge Function environment variables.

## Run it (development build)

Local build (needs Android SDK / Xcode):

```bash
npm run android     # builds and installs a debug development build, then starts Metro
npm run ios         # same for iOS (macOS + Xcode)
```

Cloud build with EAS (no local native toolchain needed):

```bash
npm install -g eas-cli
eas login
eas build --profile development --platform android   # internal APK with the dev client
eas build --profile development --platform ios       # simulator build
```

Then start the bundler and open the installed dev build:

```bash
npm start
```

The dev build reads the JS bundle from Metro, so `npm start` must be running while the app is open.

## Scripts

| Script                          | What it does                                        |
| ------------------------------- | --------------------------------------------------- |
| `npm start`                     | Metro bundler (for a dev build)                     |
| `npm run android`               | Local Android development build                     |
| `npm run ios`                   | Local iOS development build                         |
| `npm run web`                   | Web bundler (NFC check reports no hardware)         |
| `npm run typecheck`             | `tsc --noEmit`                                      |
| `npm run lint`                  | ESLint (Expo config + Prettier)                     |
| `npm run format`                | Prettier write                                      |
| `npm run format:check`          | Prettier check                                      |
| `npm run assets:icons`          | Regenerates the placeholder app icons               |
| `npm run licenses:check`        | Audits the licenses of the dependency tree          |
| `npm run licenses:check:bundle` | Audits the licenses of what ships in the app bundle |

The app icons are generated placeholders (a brand tile with an NFC ring) and are **not committed**:
`npm install` runs `postinstall` and recreates them, so a fresh clone works out of the box.

## Project structure

```
app/                     expo-router screens (file based routing)
  _layout.tsx            root stack, theme, i18n bootstrap
  index.tsx              home placeholder + language switcher + env status
  nfc-check.tsx          "is NFC supported on this device?" screen
features/
  nfc/
    useNfcSupport.ts     reads NFC hardware/adapter state
    components/          screen components for the NFC feature
lib/
  env.ts                 EXPO_PUBLIC_* configuration with validation
  supabase.ts            lazily created Supabase client (AsyncStorage sessions)
  theme.ts               colors, spacing, radius
  app-reload.ts          reload used after a layout direction change
i18n/
  index.ts               i18next init
  languages.ts           supported languages + layout direction rules
  storage.ts             stores the language picked in the app
  types.ts               typed translation resources
  locales/{en,fr,ar}.ts  translation files (English is the source of truth)
  components/            LanguageSwitcher
types/env.d.ts           typing for the EXPO_PUBLIC_* variables
scripts/generate-icons.mjs  regenerates the placeholder app icons
assets/images/           app icons (generated placeholders, not committed)
```

## Notes for this phase

- **NFC check.** `features/nfc/useNfcSupport.ts` calls `NfcManager.isSupported()` and, on Android,
  `NfcManager.isEnabled()` (iOS has no separate adapter toggle). The Expo config plugin
  (`react-native-nfc-manager`) adds the `android.permission.NFC` permission, the iOS
  `NFCReaderUsageDescription` and the iOS NFC entitlements.
- **iOS NFC.** The Apple Developer account must have the _Near Field Communication Tag Reading_
  capability enabled for the bundle identifier, otherwise the entitlement is rejected at install time.
- **i18n.** Every user-facing string goes through `t()` from day one. Layout uses logical
  properties (`marginStart`, `paddingEnd`, `flexDirection: 'row'`) so Arabic renders right-to-left.
- **Language and layout direction.** The direction follows the **app language only**, never the
  system locale: English and French are LTR, Arabic is RTL. The language picked in the app is
  stored on the device and restored on the next start, so the direction survives a restart.
  React Native resolves the direction on Android as
  `isRTL = supportsRtl && (forceRTL || (allowRTL && deviceLocaleIsRTL))`: there is no "force LTR"
  flag, so an LTR language opts out of RTL with `I18nManager.allowRTL(false)` while Arabic forces
  RTL with `allowRTL(true)` and `forceRTL(true)`. React Native persists both flags, so the reload
  applies them for good.
- **Native direction settings.** The `expo-localization` config plugin keeps
  `android:supportsRtl="true"` (React Native needs it, otherwise Arabic can never be RTL), adds
  `locale|layoutDirection` to `android:configChanges` so a system locale change no longer
  recreates the activity, and limits the app languages to en/fr/ar.
- **Supabase.** The client is created lazily so a missing `.env` shows a setup hint on the home
  screen instead of crashing at startup.

### When a new build is needed

- **JS only** (screens, i18n, lib): a Metro reload is enough, `npm start` picks it up.
- **`app.json` changed** (config plugins, permissions, bundle id): the native project changes, so
  the app has to be rebuilt:

```bash
eas build --profile development --platform android   # or: npx expo run:android
```

A language switch reloads the app at runtime: expo-updates on an EAS build, the dev client
reload in a local development build (expo-updates is disabled there).

## Licenses

Only permissive licenses are allowed in the dependency tree (MIT, Apache-2.0, BSD, ISC). Every
dependency, its license and why we use it is listed in
[THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md), which is updated at the end of each phase.
`npm run licenses:check:bundle` builds the app bundle and proves that nothing outside the
allowlist ships to the user.

## Not built yet (Phase 1+)

Product import from a website domain, sticker writing (read-before-write), stock movements
(receive/sell/count/adjust), low-stock alerts and reorder suggestions, expiry tracking, profit
analytics and forecasting, AI product ideas, label printing with QR + barcode fallback, Excel/PDF
exports for accountants.

## References

Reference only, no code copied:

- [InvenTree](https://github.com/InvenTree/InvenTree) (MIT) — stock location, batch and stock movement data model
- [Open Food Facts](https://world.openfoodfacts.org/) (ODbL) — food product lookup API
- [React Native NFC ReWriter](https://github.com/wiktornowicki/NfcReactNative) (MIT) — NFC read/write patterns

Check each license before reusing any code from these projects.
