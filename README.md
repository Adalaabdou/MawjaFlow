# MawjaFlow

Multi-tenant stock management for small businesses in Tunisia, built around NFC stickers on products.

**Status: Phase 2 — domain import and product catalogue.** The Supabase schema with Row Level
Security, the sign-up / sign-in screens, the business creation, the language switcher with full RTL,
the product catalogue and the import of a website catalogue (Edge Function) are in place. The NFC
sticker features come in the next phases.

## Tech stack

| Layer   | Choice                                                                  |
| ------- | ----------------------------------------------------------------------- |
| Mobile  | Expo (SDK 58) + React Native + TypeScript, **development build**        |
| NFC     | `react-native-nfc-manager` (Android + iOS) with its Expo config plugin  |
| Backend | Supabase (Postgres, Auth, Row Level Security, Edge Functions)           |
| Import  | Supabase Edge Function `import-domain` (Deno), `zod` for the validation |
| Routing | `expo-router` (`app/` directory)                                        |
| i18n    | `i18next` + `react-i18next` + `expo-localization`, RTL for Arabic       |
| Styling | React Native `StyleSheet` with logical (`start`/`end`) properties       |
| Tests   | `node:test` (built into Node 22+) for the parsers and the SSRF guard    |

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

| Script                          | What it does                                               |
| ------------------------------- | ---------------------------------------------------------- |
| `npm start`                     | Metro bundler (for a dev build)                            |
| `npm run android`               | Local Android development build                            |
| `npm run ios`                   | Local iOS development build                                |
| `npm run web`                   | Web bundler (NFC check reports no hardware)                |
| `npm run typecheck`             | `tsc --noEmit`                                             |
| `npm run lint`                  | ESLint (Expo config + Prettier)                            |
| `npm test`                      | Unit tests of the Edge Function parsers and the SSRF guard |
| `npm run format`                | Prettier write                                             |
| `npm run format:check`          | Prettier check                                             |
| `npm run assets:icons`          | Regenerates the placeholder app icons                      |
| `npm run licenses:check`        | Audits the licenses of the dependency tree                 |
| `npm run licenses:check:bundle` | Audits the licenses of what ships in the app bundle        |

The app icons are generated placeholders (a brand tile with an NFC ring) and are **not committed**:
`npm install` runs `postinstall` and recreates them, so a fresh clone works out of the box.

## Project structure

```
app/                     expo-router screens (file based routing)
  _layout.tsx            root stack, theme, i18n bootstrap, auth + business providers
  index.tsx              entry screen: sends the user to /sign-in, /onboarding or /home
  sign-in.tsx            email + password sign in
  sign-up.tsx            account creation
  onboarding.tsx         business creation, business list, business switch
  home.tsx               current business, account, language, NFC check
  products.tsx           catalogue: search, archive filter, add and import
  product/[id].tsx       product detail: fields, variants, archive, delete
  product/new.tsx        manual "add a product" form
  import.tsx             domain, ownership confirmation, progress, review list
  nfc-check.tsx          "is NFC supported on this device?" screen
features/
  auth/AuthProvider.tsx     Supabase session, sign in / sign up / sign out
  business/BusinessProvider.tsx  businesses of the user, current business, role
  import/
    importApi.ts            calls the Edge Function, follows the progress of a job
    errorKeys.ts            the error codes of the function and their translation
    types.ts                the shape of an import (mirrors the schema of the function)
  products/queries.ts    read and write the products and their variants
  nfc/
    useNfcSupport.ts     reads NFC hardware/adapter state
    components/          screen components for the NFC feature
  ui/                    TextField, PrimaryButton
lib/
  env.ts                 EXPO_PUBLIC_* configuration with validation
  supabase.ts            lazily created Supabase client (AsyncStorage sessions)
  slug.ts                shop name -> URL friendly slug
  product-match.ts       finds the products of the shop that already exist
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
types/deno.d.ts          typing of the Deno runtime used by the Edge Function
supabase/
  migrations/            numbered SQL migrations (applied in this order)
  seed.sql               demo user + demo business
  tests/                 pgTAP tests for the Row Level Security
  functions/import-domain/
    index.ts             the Edge Function: auth, business, rate limit, import
    deno.json            the import map of the function (npm:zod, npm:@supabase/supabase-js)
    _shared/             the pure modules: parsers, SSRF guard, HTTP client, robots, LLM
    _tests/              unit tests and their fixtures (no network)
docs/er-diagram.md       text ER diagram and the tenant isolation rules
scripts/generate-icons.mjs  regenerates the placeholder app icons
assets/images/           app icons (generated placeholders, not committed)
```

## Database (Supabase)

The schema lives in `supabase/migrations/` as six numbered files, so each one can be reviewed
before it is applied:

| File                          | What it does                                                                                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `202612210001_types.sql`      | enums (`member_role`, `movement_type`, `tag_status`, `location_kind`), `updated_at` and business creator triggers                                    |
| `202612210002_businesses.sql` | `businesses`, `business_members` (owner / staff)                                                                                                     |
| `202612210003_catalogue.sql`  | `products`, `variants` (size, colour, sku, cost, price), `locations`                                                                                 |
| `202612210004_stock.sql`      | `batches` (qty, expiry date), `tags` (uid, tag_url, variant, batch, status), `stock_movements` and the trigger that keeps the batch quantity in sync |
| `202612210005_rls.sql`        | RLS helpers, policies on the eight tables, grants                                                                                                    |
| `202612210006_import.sql`     | the website of the business and its ownership confirmation, the archive flag of a product, the import jobs                                           |

Apply them **after review**, in numeric order:

```bash
supabase db push        # applies every migration of supabase/migrations to the linked project
```

The same files can be pasted one by one into the Supabase dashboard → **SQL Editor**, in the same
order. `supabase db push` is the only command that changes a database; the app never migrates by
itself.

> The Supabase GitHub integration deploys the migrations that reach `main` to the production
> database. `main` must therefore only ever receive migrations that have been reviewed.

Seed data and tests:

```bash
supabase db reset       # local database: applies the migrations + supabase/seed.sql
supabase test db        # runs supabase/tests/rls_isolation_test.sql (pgTAP)
```

`supabase/seed.sql` creates the demo user `demo@mawjaflow.app` (password `demo1234`) with a complete
demo business. The RLS test proves the core rule of the product: a user of business A can neither
read nor write the rows of business B.

The data model is documented as text in [docs/er-diagram.md](./docs/er-diagram.md).

### Tenant isolation in short

- Every tenant table carries `business_id`.
- Composite foreign keys `(parent_id, business_id)` make a cross-tenant link impossible, even for
  the database owner.
- Row Level Security is the second layer: the policies only let a user touch the businesses they
  are a member of.
- `stock_movements` is append-only: it has no update and no delete policy, so the history stays
  trustworthy for the accountant exports.

## Importing a website catalogue

The Edge Function `supabase/functions/import-domain` reads the catalogue of a website and gives it
back normalised, so the app can show it for review before anything is saved.

**The strategies are tried in this order, the first one that returns products wins:**

| Order | Strategy    | What it reads                                           |
| ----- | ----------- | ------------------------------------------------------- |
| a     | Shopify     | `/products.json` (paginated)                            |
| b     | WooCommerce | `/wp-json/wc/store/v1/products` (paginated)             |
| c     | sitemap.xml | the product pages, then their schema.org JSON-LD        |
| d     | fallback    | the visible text of the pages, read by a language model |

The fallback only works when a provider is configured (see the secrets below). Every product it
returns is flagged **"AI-extracted, review needed"**: the answer of the model is validated against
a strict `zod` schema and a product that does not match the schema is dropped, never saved. The
text of a page is untrusted data: it is wrapped in a tag, the instructions of the page are never
followed, and the model never gets a tool to call.

**Protection against SSRF and abuse (all of it is in `_shared/`):**

- only `http` and `https`, only the ports 80 and 443, no credentials in the URL;
- the host name is resolved and **every** address it returns is checked: a single private, loopback,
  link-local or metadata address (`127.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`,
  `::1`, `fc00::/7`, …) refuses the whole request;
- every redirect is checked again, at most three redirects are followed;
- 15 s timeout per request, 5 MB maximum per answer, 500 products maximum per import, 20 pages
  maximum;
- the `robots.txt` of the site is read first and the forbidden pages are never requested;
- a clear `User-Agent` and one request per second and per host;
- 10 imports per hour and per user, 30 per hour and per business;
- the raw HTML of a page never goes back to the app.

### Deploying the function

The function is **not** deployed by this branch. After the review:

```bash
supabase functions deploy import-domain
```

The secrets of the function (the key of the language model stays in Supabase, it never enters the
app bundle):

```bash
supabase secrets set LLM_PROVIDER=openai-compatible LLM_BASE_URL=https://api.example.com LLM_MODEL=the-model LLM_API_KEY=the-key
```

`LLM_PROVIDER` selects the adapter (`openai-compatible` speaks the protocol of MiniMax, OpenAI,
OpenRouter and others). Without these secrets the first three strategies still work, only the
fallback is unavailable.

### Manual test checklist

| #   | Case                                | What to do                                        | Expected                                                                                                          |
| --- | ----------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | A Shopify store                     | import its address                                | the platform is `Shopify`, the products of `/products.json` are listed                                            |
| 2   | A WooCommerce shop                  | import its address                                | the platform is `WooCommerce`, the products of the Store API are listed                                           |
| 3   | A site with neither                 | import its address                                | the platform is `schema.org` or `Language model`, the products are listed or the screen says no product was found |
| 4   | An internal address                 | import `http://localhost` or `http://192.168.1.1` | the import is refused, the screen says the address is not allowed                                                 |
| 5   | A site whose robots.txt forbids `/` | import its address                                | the import is refused, the screen says robots.txt forbids it                                                      |
| 6   | A site that does not answer         | import an address that does not exist             | the screen says the site could not be reached                                                                     |
| 7   | The same import twice               | import the same address again                     | the products are matched with the existing ones, skip / update / keep both                                        |
| 8   | A staff member                      | sign in as a staff member and import              | the confirmation of the website is refused, only an owner can do it                                               |
| 9   | The three languages                 | switch the language of the import screen          | the screen is right to left in Arabic, nothing is cut off                                                         |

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
- **Auth.** The screens call Supabase Auth with the anon key. The tenant isolation is **not** done
  in the app: it is enforced by the Row Level Security policies of the database, so a modified
  client cannot read another business.
- **Business creation.** The client inserts the business without a `created_by`: a database trigger
  fills it with the session user, so nobody can create a business in the name of somebody else.
  The creator then inserts their own membership row with the role `owner`.
- **The import and the catalogue.** The Edge Function uses the token of the signed in user, never
  the service role key: the Row Level Security of the database decides what it may read and write.
  The business is resolved from the database (the website has to be confirmed for it), not from the
  body of the request. The app only writes the products the user kept, with the same rules as every
  other screen.
- **Duplicates.** A product of the import is matched with the catalogue by SKU first, then by name
  without accents and without punctuation. The user chooses: skip, update the existing product or
  keep both.
- **Archive instead of delete.** A product that has a stock history cannot be deleted (the database
  refuses it), so the catalogue offers the archive, and the archived products are hidden by default.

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

## Not built yet (Phase 3+)

Sticker writing (read-before-write), the stock movements in the app (receive/sell/count/adjust),
the product images (only their address is stored for now), low-stock alerts and reorder suggestions,
expiry tracking, profit analytics and forecasting, AI product ideas, label printing with QR +
barcode fallback, Excel/PDF exports for accountants.

## References

Reference only, no code copied:

- [InvenTree](https://github.com/InvenTree/InvenTree) (MIT) — stock location, batch and stock movement data model
- [Open Food Facts](https://world.openfoodfacts.org/) (ODbL) — food product lookup API
- [React Native NFC ReWriter](https://github.com/wiktornowicki/NfcReactNative) (MIT) — NFC read/write patterns

Check each license before reusing any code from these projects.
