# MawjaFlow

Multi-tenant stock management for small businesses in Tunisia, built around NFC stickers on products.

**Status: Phase 3 — NFC tagging.** The Supabase schema with Row Level Security, the sign-up /
sign-in screens, the business creation, the language switcher with full RTL, the product catalogue,
the import of a website catalogue (Edge Function) and the tagging of the stickers are in place. The
stock movements in the app, the product images and the alerts come in the next phases.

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
| Tests   | `node:test` (built into Node 22+): parsers, SSRF guard, NFC rules       |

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

| Script                          | What it does                                                         |
| ------------------------------- | -------------------------------------------------------------------- |
| `npm start`                     | Metro bundler (for a dev build)                                      |
| `npm run android`               | Local Android development build                                      |
| `npm run ios`                   | Local iOS development build                                          |
| `npm run web`                   | Web bundler (NFC check reports no hardware)                          |
| `npm run typecheck`             | `tsc --noEmit`                                                       |
| `npm run lint`                  | ESLint (Expo config + Prettier)                                      |
| `npm test`                      | Unit tests: the Edge Function parsers, the SSRF guard, the NFC rules |
| `npm run format`                | Prettier write                                                       |
| `npm run format:check`          | Prettier check                                                       |
| `npm run assets:icons`          | Regenerates the placeholder app icons                                |
| `npm run licenses:check`        | Audits the licenses of the dependency tree                           |
| `npm run licenses:check:bundle` | Audits the licenses of what ships in the app bundle                  |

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
  tag/index.tsx          tagging a sticker: product, variant, stock, read, confirm, write
  tag/inspect.tsx        inspect a sticker, lock it or take the lock off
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
    tagSession.ts        the NFC session: scan, read, write and read back, lock
    tagErrors.ts         the errors of the native layer and their stable codes
    tagUid.ts            the identifier of a sticker, in the form of the database
  tags/
    decision.ts          the rule "read before write", in pure code
    queries.ts           read and write the stickers, the batches and the movements
    errorKeys.ts         the error codes of the NFC session and of the database
  ui/                    TextField, PrimaryButton
lib/
  env.ts                 EXPO_PUBLIC_* configuration with validation
  supabase.ts            lazily created Supabase client (AsyncStorage sessions)
  slug.ts                shop name -> URL friendly slug
  product-match.ts       finds the products of the shop that already exist
  tag-id.ts              the short id of a sticker (base32) and the address on it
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
tests/                  unit tests of the app: short id, identifier, errors, NFC rules
docs/er-diagram.md       text ER diagram and the tenant isolation rules
scripts/generate-icons.mjs  regenerates the placeholder app icons
assets/images/           app icons (generated placeholders, not committed)
```

## Database (Supabase)

The schema lives in `supabase/migrations/` as seven numbered files, so each one can be reviewed
before it is applied:

| File                          | What it does                                                                                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `202612210001_types.sql`      | enums (`member_role`, `movement_type`, `tag_status`, `location_kind`), `updated_at` and business creator triggers                                    |
| `202612210002_businesses.sql` | `businesses`, `business_members` (owner / staff)                                                                                                     |
| `202612210003_catalogue.sql`  | `products`, `variants` (size, colour, sku, cost, price), `locations`                                                                                 |
| `202612210004_stock.sql`      | `batches` (qty, expiry date), `tags` (uid, tag_url, variant, batch, status), `stock_movements` and the trigger that keeps the batch quantity in sync |
| `202612210005_rls.sql`        | RLS helpers, policies on the eight tables, grants                                                                                                    |
| `202612210006_import.sql`     | the website of the business and its ownership confirmation, the archive flag of a product, the import jobs                                           |
| `202612210007_tag_lock.sql`   | `tags.locked_at` and the trigger that refuses to change a locked sticker                                                                             |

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

## Tagging a sticker

The screen `app/tag/index.tsx` writes the short address of MawjaFlow on a sticker and links it to
a variant and to a batch.

**The rule: the sticker is always read before it is written.** The flow is:

1. choose the product, then the variant (size, colour);
2. give the quantity, the lot code and the expiry date of the batch;
3. **read the sticker** — the app shows what it holds;
4. if the sticker holds something, or if the database already links it to a product, the user has
   to confirm before the content is replaced. `Cancel` is always offered;
5. the sticker is presented again, the app writes the address and **reads it back**;
6. the link is saved: the batch is created or found, a `receive` movement gives it its quantity,
   and the sticker is linked to the variant and to the batch.

What is written on the sticker is only the address `${EXPO_PUBLIC_APP_URL}/t/<short id>`. The short
id is 10 characters in Crockford base32 (no I, L, O and U, so it cannot be misread). The product
data stays in the database, the UID of the sticker is the key.

**The identifier is reserved before the write.** A sticker belongs to one business only: the
database refuses the identifier of a sticker that is already used somewhere else, and this happens
_before_ anything is written on the sticker.

**The lock.** A sticker can be locked from the "Inspect a sticker" screen, always behind a
confirmation. The lock of the database (`tags.locked_at`) is the decision of the user: the app
never writes over a locked sticker, and a trigger refuses the change even for the owner of the
business. On Android the phone also writes the lock bits of the tag, which cannot be undone; on
iPhone this is not possible and the screen says so.

The rules of the flow live in `features/tags/decision.ts` and in `features/nfc/tagSession.ts`.
They are pure code, without native access, and they are covered by the unit tests of `tests/`.

### Manual test checklist

| #   | Case                           | What to do                                                          | Expected                                                                                          |
| --- | ------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | An empty sticker               | tag a product, then present a new sticker                           | it is read as empty, written, read back and linked; the screen shows the short id and the address |
| 2   | A sticker that holds something | write an address on a sticker with another application, then tag it | its content is shown and the app asks to confirm; `Cancel` leaves the sticker untouched           |
| 3   | A sticker already linked       | tag a sticker, then tag the same sticker again for another product  | the linked product and its lot are shown, the app asks to confirm before replacing                |
| 4   | A sticker of another business  | present a sticker that was tagged in another business               | the write is refused before it starts: "this sticker is already registered"                       |
| 5   | A read only sticker            | present a sticker that was locked for good                          | the app says the sticker cannot be written, nothing is changed                                    |
| 6   | A locked sticker               | lock a sticker, then try to tag it                                  | the sticker is refused, the screen says it is locked                                              |
| 7   | A sticker that is too small    | present a sticker whose capacity is smaller than the address        | the app says the sticker is too small, nothing is written                                         |
| 8   | A failed write                 | move the sticker away during the write                              | the app says the write failed, the reservation is removed and the sticker is not linked           |
| 9   | A sticker that does not answer | tag a sticker whose read back does not give the address             | the app says the sticker did not give the address back, nothing is saved                          |
| 10  | Another sticker at the write   | present a different sticker at the write step                       | the write is refused: "another sticker was presented"                                             |
| 11  | The user gives up              | cancel the system dialog, or press "Cancel the scan"                | the scan ends at once, the screen says the scan was cancelled, nothing is written                 |
| 12  | No sticker                     | wait for the timeout                                                | the screen says no sticker was found in time                                                      |
| 13  | The inspect screen             | open "Inspect a sticker" and present a tagged sticker               | the identifier, the content, the capacity and the linked product are shown                        |
| 14  | The lock action                | lock the sticker from the inspect screen                            | a confirmation is asked first, then the sticker is locked and the screen says so                  |
| 15  | The unlock action              | unlock the sticker from the inspect screen                          | the lock of the app is taken off; on Android the physical lock stays                              |
| 16  | The three languages            | switch the language of the tagging screen                           | the screen is right to left in Arabic, nothing is cut off                                         |

## Notes for this phase

- **Read before write.** The rule of the product: a sticker is never written without being read
  first. The decision is pure code (`features/tags/decision.ts`), so it can be tested without a
  phone: an empty and unknown sticker is written, a sticker that holds something or that is
  already linked asks for a confirmation, a locked sticker is refused.
- **The write is checked.** After the write the sticker is read back and the address has to come
  back. A sticker that does not answer is a failure and nothing is saved.
- **The second scan.** The write asks for the sticker again and checks that its identifier is
  the one the user confirmed: another sticker is refused.
- **The reservation.** The identifier of the sticker is reserved in the database _before_ the
  write, so a sticker that belongs to another business is refused before it is touched.
- **The quantity of a batch.** `batches.qty` is always the sum of the movements: the tagging flow
  creates the batch with a quantity of zero and records a `receive` movement, which gives it its
  quantity. A sticker that is tagged again for the same variant keeps its batch, so the stock is
  not counted twice.
- **The physical lock.** `makeReadOnly()` only works on Android and cannot be undone. The
  database lock (`tags.locked_at`) is the decision of the user and can be taken off. The screen
  says clearly when the device was not able to lock the sticker for good.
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

## Not built yet (Phase 4+)

The stock movements in the app (sell / count / adjust, the reception is done by the tagging), the
product images (only their address is stored for now), low-stock alerts and reorder suggestions,
expiry tracking, profit analytics and forecasting, AI product ideas, label printing with QR +
barcode fallback, Excel/PDF exports for accountants.

## References

Reference only, no code copied:

- [InvenTree](https://github.com/InvenTree/InvenTree) (MIT) — stock location, batch and stock movement data model
- [Open Food Facts](https://world.openfoodfacts.org/) (ODbL) — food product lookup API
- [React Native NFC ReWriter](https://github.com/wiktornowicki/NfcReactNative) (MIT) — NFC read/write patterns

Check each license before reusing any code from these projects.
