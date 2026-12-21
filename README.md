# MawjaFlow

Multi-tenant stock management for small businesses in Tunisia, built around NFC stickers on products.

**Status: Phase 5 — labels and exports.** The Supabase schema with Row Level Security, the sign-up /
sign-in screens, the business creation, the language switcher with full RTL, the product catalogue,
the import of a website catalogue (Edge Function), the tagging of the stickers, the stock operations,
the quick stocktake, the alerts with push notifications, the label printing and the exports for the
accountant are in place. The stock locations, the product images and the purchase orders come in the
next phases.

## Tech stack

| Layer   | Choice                                                                  |
| ------- | ----------------------------------------------------------------------- |
| Mobile  | Expo (SDK 58) + React Native + TypeScript, **development build**        |
| NFC     | `react-native-nfc-manager` (Android + iOS) with its Expo config plugin  |
| Backend | Supabase (Postgres, Auth, Row Level Security, Edge Functions)           |
| Import  | Supabase Edge Function `import-domain` (Deno), `zod` for the validation |
| Routing | `expo-router` (`app/` directory)                                        |
| i18n    | `i18next` + `react-i18next` + `expo-localization`, RTL for Arabic       |
| Print   | `expo-print` (HTML → PDF, print window) + `expo-sharing`                |
| Labels  | QR code (`qrcode`) and Code 128 barcode written by the app              |
| Files   | `expo-file-system` for the `.xlsx` of the accountant                    |
| Styling | React Native `StyleSheet` with logical (`start`/`end`) properties       |
| Tests   | `node:test` + `tsx` for the TypeScript: parsers, SSRF guard, NFC rules  |

## Prerequisites

- Node.js **20.6** or newer (the unit tests need `node --import`) and npm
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

| Script                          | What it does                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `npm start`                     | Metro bundler (for a dev build)                                                                                |
| `npm run android`               | Local Android development build                                                                                |
| `npm run ios`                   | Local iOS development build                                                                                    |
| `npm run web`                   | Web bundler (NFC check reports no hardware)                                                                    |
| `npm run typecheck`             | `tsc --noEmit`                                                                                                 |
| `npm run lint`                  | ESLint (Expo config + Prettier)                                                                                |
| `npm test`                      | Unit tests: the Edge Function parsers, the SSRF guard, the NFC rules, the stock rules, the alerts and the push |
| `npm run format`                | Prettier write                                                                                                 |
| `npm run format:check`          | Prettier check                                                                                                 |
| `npm run assets:icons`          | Regenerates the placeholder app icons                                                                          |
| `npm run licenses:check`        | Audits the licenses of the dependency tree                                                                     |
| `npm run licenses:check:bundle` | Audits the licenses of what ships in the app bundle                                                            |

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
  stock/index.tsx        the four operations: receive, sell, count, adjust
  stock/stocktake.tsx    quick stocktake: scan many stickers, then the differences
  stock/thresholds.tsx   the low-stock threshold of every variant
  stock/reorder.tsx      the variants that have to be ordered again
  stock/expiry.tsx       the batches that expire, the oldest first
  labels/index.tsx       the labels of a variant, printed on the label paper
  exports/index.tsx      the exports of the accountant: .xlsx or PDF
  analytics/index.tsx    the five analytics: margin, best sellers, dead stock, season, forecast
  analytics/margin.tsx   the margin of every product of a period
  analytics/best-sellers.tsx  the variants that sold the most pieces
  analytics/dead-stock.tsx    the batches that did not move for N days
  analytics/seasonality.tsx   the sales month by month, and the season of the shop
  analytics/forecast.tsx      what the variants will sell in the next seven days
  ideas/index.tsx        the product ideas of the AI, and the dismissal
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
  stock/
    movements.ts         the rules of the four movements, in pure code
    math.ts              the maths of the stock: the effect of a movement, the negative stock
    expiry.ts            the rule of the expiry of a batch, in pure code
    queries.ts           the movements, the thresholds and the views of the alerts
    errorKeys.ts         the translation keys of the stock screens
  analytics/
    reports.ts           the computations of the five screens, in pure code
    queries.ts           the rows of the movements, of the catalogue and of the batches
    data.ts              turns the rows into the data of the screens
    useAnalytics.ts      the hook that reads the data of the screens
  ideas/
    api.ts               calls the Edge Function of the suggestions
    queries.ts           read and dismiss the suggestions of the business
    errorKeys.ts         the error codes of the function and their translation
  labels/
    barcode.ts           the Code 128 encoder, with the patterns of the standard
    qr.ts                the QR code of a label
    label.ts             what a label holds, and its HTML
    sheet.ts             the A4 page and the grid of labels
    queries.ts           the batches of a variant
  exports/
    types.ts             the shape of a report, shared by the PDF and the spreadsheet
    reports.ts           the computations of the four reports, in pure code
    xlsx.ts              the writer of the spreadsheet
    zip.ts               the writer of the ZIP that holds the spreadsheet
    pdf.ts               the HTML of a report, printed as a PDF
    queries.ts           the data of the reports
    translate.ts         the words of a report
    keys.ts              the translation keys of the reports
    typeKeys.ts          the translation keys of the kinds of movement
  files/
    print.ts             printing a page, writing it as a PDF
    share.ts             writing a file and sharing it
  push/token.ts         registers the push token of the phone
  ui/                    TextField, PrimaryButton, PeriodPicker, errorMessage
lib/
  env.ts                 EXPO_PUBLIC_* configuration with validation
  supabase.ts            lazily created Supabase client (AsyncStorage sessions)
  slug.ts                shop name -> URL friendly slug
  product-match.ts       finds the products of the shop that already exist
  tag-id.ts              the short id of a sticker (base32) and the address on it
  theme.ts               colors, spacing, radius
  html.ts                escaping of the HTML, formatting of the numbers
  money.ts               the currency of the business and its decimals
  dates.ts               the days of the app, read in UTC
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
  functions/stock-alerts/
    index.ts             the scheduled Edge Function: the alerts and the push messages
    deno.json            the import map of the function (npm:@supabase/supabase-js)
    _shared/             the pure modules: the alerts and the push client
    _tests/              unit tests of the alerts and of the push client (no network)
  functions/product-ideas/
    index.ts             the Edge Function: auth, business, rate limit, the model
    deno.json            the import map of the function (npm:zod, npm:@supabase/supabase-js)
    _shared/             the pure modules: the patterns, the model client, the answer
    _tests/              unit tests of the patterns and of the suggestions (no network)
tests/                  unit tests of the app: short id, identifier, errors, NFC rules,
                        stock maths, expiry, overwrite warning, RLS policies
docs/
  er-diagram.md          text ER diagram and the tenant isolation rules
  DEPLOYMENT.md          how to put the app in the hands of a shop (EAS, Supabase, stores)
  PRIVACY.md             the outline of the privacy policy
  QUALITY_REVIEW.md      the audit of the screens: RTL, errors, accessibility, performance
scripts/generate-icons.mjs  regenerates the placeholder app icons
assets/images/           app icons (generated placeholders, not committed)
```

## Database (Supabase)

The schema lives in `supabase/migrations/` as nine numbered files, so each one can be reviewed
before it is applied:

| File                             | What it does                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `202612210001_types.sql`         | enums (`member_role`, `movement_type`, `tag_status`, `location_kind`), `updated_at` and business creator triggers                                                          |
| `202612210002_businesses.sql`    | `businesses`, `business_members` (owner / staff)                                                                                                                           |
| `202612210003_catalogue.sql`     | `products`, `variants` (size, colour, sku, cost, price), `locations`                                                                                                       |
| `202612210004_stock.sql`         | `batches` (qty, expiry date), `tags` (uid, tag_url, variant, batch, status), `stock_movements` and the trigger that keeps the batch quantity in sync                       |
| `202612210005_rls.sql`           | RLS helpers, policies on the eight tables, grants                                                                                                                          |
| `202612210006_import.sql`        | the website of the business and its ownership confirmation, the archive flag of a product, the import jobs                                                                 |
| `202612210007_tag_lock.sql`      | `tags.locked_at` and the trigger that refuses to change a locked sticker                                                                                                   |
| `202612210008_stock_alerts.sql`  | the low-stock threshold of a variant, the push tokens, the log of the alerts, and the two views of the dashboard (the stock with its sales speed, the batches that expire) |
| `202612210009_product_ideas.sql` | the suggestions of the AI (`product_ideas`), and the two views of the analytics (`sales_movements`, `batch_last_movement`)                                                 |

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

## Stock operations

The screen `app/stock/index.tsx` writes the four movements of the database. Every operation starts
with a sticker: the sticker gives the variant and the batch, the quantity is then written as one
movement.

| Operation | What it does                            | The quantity       |
| --------- | --------------------------------------- | ------------------ |
| Receive   | the stock that just arrived             | positive           |
| Sell      | the stock that just left                | positive           |
| Count     | the counted quantity replaces the batch | zero is allowed    |
| Adjust    | a correction                            | signed, never zero |

`batches.qty` is never written by the app: it is always the sum of the movements, and the trigger
of the database updates it. A sale that would make the stock negative is refused by the database.

## The quick stocktake

The screen `app/stock/stocktake.tsx` scans many stickers in a row, without a form for each of them.
When the user is done, the app compares what was found with what was expected:

- the stickers that were scanned, grouped by batch, with the number found and the number expected;
- the batches that have stickers but were not scanned.

The user can then write the quantity they really counted: every difference is written as a `count`
movement, exactly what a physical inventory does.

## The alerts

Three screens answer the questions of a shopkeeper:

- **Low-stock thresholds** (`app/stock/thresholds.tsx`): the quantity below which a variant is low,
  set for each variant.
- **To order again** (`app/stock/reorder.tsx`): the variants whose stock is low, or that will not
  last 30 days at the speed of the last 30 days. The speed is the number of pieces sold in the
  last 30 days divided by 30. The suggested quantity is the bigger of "the threshold minus the
  stock" and "30 days of sales minus the stock".
- **Expiry dates** (`app/stock/expiry.tsx`): the batches with an expiry date, the oldest first
  (FIFO): the expired ones, then the ones that expire within 30 days.

The dashboard (`app/home.tsx`) shows the four numbers (low stock, to order, expiring, expired) and
the three variants that have to be ordered the soonest.

The two views behind these screens (`variant_stock_summary` and `expiring_batches`) are
`security invoker`: the Row Level Security of the tables below them still decides what a user sees.

## The push notifications

The phone registers its push token in `push_tokens` when the user opens the dashboard. The app
never reads the token again.

The Edge Function `supabase/functions/stock-alerts` is called by a schedule, once a day. It reads
the alerts of every business, sends one message per alert to the phones of that business, in the
language of each phone, and writes what it sent in `stock_alerts`: **the same alert is never sent
twice on the same day**. A phone that Expo does not know any more is removed from the database.

The function is not callable from the app: it only accepts the service role key, which only the
schedule holds.

### Scheduling the function

The simplest way, with no SQL and no secret to manage:

Supabase → Edge Functions → `stock-alerts` → **Schedules** → create a schedule with `0 7 * * *`
(once a day at 07:00 UTC).

The SQL way, with `pg_cron` and `pg_net`. The migration creates the job when the two secrets of the
project are in the vault:

```sql
-- once, in the SQL editor of the project
select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co', 'mawjaflow_project_url', 'MawjaFlow project URL');
select vault.create_secret('YOUR-SERVICE-ROLE-KEY', 'mawjaflow_service_role_key', 'MawjaFlow service role key');
```

Then apply the migration again. Without the two secrets the migration still applies: it only says
that the schedule has to be created by hand.

### Deploying the function

```bash
supabase functions deploy stock-alerts
```

The optional secret of Expo (it raises the quota of the push service):

```bash
supabase secrets set EXPO_ACCESS_TOKEN=your-expo-access-token
```

To try the function without waiting for the schedule:

```bash
supabase functions invoke stock-alerts --header "Authorization: Bearer YOUR-SERVICE-ROLE-KEY"
```

### Manual test checklist

| #   | Case                            | What to do                                            | Expected                                                      |
| --- | ------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------- |
| 1   | A reception                     | scan a tagged sticker, "Receive", 10                  | the batch grows by 10, a `receive` movement in the history    |
| 2   | A sale                          | the same sticker, "Sell", 3                           | the batch shrinks by 3, a `sell` movement                     |
| 3   | A sale bigger than the stock    | the same sticker, "Sell", 100                         | refused: the movement would make the stock negative           |
| 4   | A count                         | the same sticker, "Count", 8                          | the batch becomes 8, a `count` movement                       |
| 5   | An adjustment                   | the same sticker, "Adjust", -2                        | the batch shrinks by 2, a signed movement                     |
| 6   | An adjustment of zero           | the same sticker, "Adjust", 0                         | refused, the quantity has to be greater than zero             |
| 7   | A quantity that is not a number | the same sticker, "Receive", "12abc"                  | refused before the request                                    |
| 8   | A sticker without a batch       | scan a sticker that was never tagged                  | "this sticker is not linked to a batch"                       |
| 9   | The quick stocktake             | scan three stickers, then stop                        | the list shows the stickers found against the ones expected   |
| 10  | A stocktake with a difference   | write a counted quantity different from the stock     | a `count` movement is written and the batch follows           |
| 11  | A low-stock threshold           | set a threshold of 5 on a variant that has 3 pieces   | the variant is low, the dashboard counts it                   |
| 12  | The reorder list                | sell 10 pieces a day, keep 20 in stock                | the variant is suggested, with the quantity to order          |
| 13  | The expiry list                 | set an expiry date in the past and another in 10 days | the expired batch comes first, then the one that expires soon |
| 14  | The dashboard                   | open the home screen                                  | the four numbers and the three suggestions are there          |
| 15  | A push                          | register the phone, then run the function             | the phone receives the alert, in the language of the app      |
| 16  | The same alert twice            | run the function twice on the same day                | the second run sends nothing                                  |

## The labels

The screen `app/labels/index.tsx` prints the labels of a variant on the label paper of the shop.

A label holds the name of the product, the size and the colour, the price, and — when a batch is
chosen — its lot code and its expiry date. Two codes are printed with it:

- a **QR code** that carries the key of the variant: a camera reads it;
- a **Code 128 barcode** that carries the same key, or the batch when the key cannot be written in
  a Code 128 (a key in Arabic, for instance): a laser scanner reads it.

Both codes are drawn by the app as SVG, so they stay sharp whatever the size of the paper is. The
Code 128 is written by the app itself (`features/labels/barcode.ts`), with the patterns of the
standard ISO/IEC 15417: three bars and three spaces of 11 modules per symbol, and the check symbol of
the standard. The unit tests read a barcode back from the SVG and check it against the table of the
standard, so a wrong pattern cannot reach the printer.

The page is an **A4 page** (`@page { size: A4 }`) with a grid of labels on it. The grid is the one of
the paper of the shop: **fourteen labels by default** (two columns and seven rows, the usual A4 label
paper), and it goes from one column and one row to three columns and eight rows.

The user picks the product, the variant and, if they want the lot and the expiry date, the batch.
Then they choose how many labels to print — the page tells them how many sheets that is — and they
press **Print** (the print window of the system) or **Share** (the PDF is written in the cache and
sent to another application: mail, cloud, WhatsApp…).

> The QR code of a label carries the key of the variant. A public page of the product does not exist
> yet: it will come with the phase of the catalogue for the customers.

## The exports for the accountant

The screen `app/exports/index.tsx` writes four reports, each one in two formats:

| Report          | What it holds                                                             |
| --------------- | ------------------------------------------------------------------------- |
| Stock valuation | the stock of every variant, with its cost and its total value             |
| Movements       | every movement of a period: the date, the type, the variant, the quantity |
| Expiring items  | the batches that have an expiry date, the oldest first                    |
| Sales summary   | the sales of a period, by day and by variant, with the revenue            |

The file is either a **spreadsheet** (`.xlsx`) or a **PDF**. Both are written from the same report, so
the numbers are always the same.

- The **PDF** is printed by `expo-print`: the report is an HTML table, and the printer of the device
  turns it into a page. The header of the table is repeated on every page.
- The **spreadsheet** is written by the app: an `.xlsx` is a ZIP of XML files, and the app writes both
  (`features/exports/zip.ts` and `features/exports/xlsx.ts`). The sheet holds a frozen header, bold
  totals, and the numbers as numbers — not as text — so the accountant can sum them.

**Everything follows the language of the app.** The headers, the kinds of movement and the titles are
translated; the PDF is written with `dir="rtl"` in Arabic and the numbers are aligned to the end of
the line; the sheet carries `rightToLeft="1"`, so Excel opens it from right to left.

The movements report shows the **signed effect** of each movement on the stock: a reception is
positive, a sale is negative, an adjustment is signed as it was recorded. A count is an absolute
quantity, not a flow: it is shown as it is and it is left out of the total. The days of a period are
read in UTC, the same timezone the database uses.

### Manual test checklist

| #   | Case                      | What to do                                          | Expected                                                            |
| --- | ------------------------- | --------------------------------------------------- | ------------------------------------------------------------------- |
| 1   | The labels of a variant   | pick a product, a variant, 30 labels, "Print"       | the print window opens with the labels on an A4 page                |
| 2   | The grid                  | 2 columns and 7 rows                                | fourteen labels per sheet, three sheets for thirty labels           |
| 3   | The grid of another paper | 1 column and 12 rows → then the maximum             | the grid stays between 1 and 3 columns and 1 and 8 rows             |
| 4   | The label of a batch      | pick a batch                                        | the lot code and the expiry date are printed on the label           |
| 5   | The QR code               | scan the printed QR with a camera                   | the key of the variant is read                                      |
| 6   | The barcode               | scan the printed barcode with a scanner             | the key of the variant is read                                      |
| 7   | A key that is not ASCII   | a variant whose key is in Arabic                    | the barcode carries the batch, the QR carries the key               |
| 8   | The PDF of the labels     | "Share"                                             | a PDF is sent to another application                                |
| 9   | The valuation             | "Stock valuation", "Create the file"                | a spreadsheet with the stock, its cost and its total                |
| 10  | The valuation in Arabic   | switch the language to Arabic, then create it again | the headers are in Arabic and the sheet opens from right to left    |
| 11  | The movements             | "Movements", a period of one month                  | the lines of the period, the oldest first                           |
| 12  | A period that is wrong    | a first day after the last day                      | refused: the first day must be before the last day                  |
| 13  | The expiring items        | "Expiring items"                                    | the batches that expire, the oldest first                           |
| 14  | The sales                 | "Sales summary", a period of one month              | one line per day and per variant, with the revenue                  |
| 15  | The PDF of a report       | format "PDF", "Create the file"                     | a PDF with the title, the columns and the totals                    |
| 16  | The spreadsheet in Excel  | open the `.xlsx` in Excel                           | the header is frozen, the totals are in bold, the cells are numbers |

## The analytics

The screen `app/analytics/index.tsx` opens five screens, all of them on the movements of the business:

| Screen             | What it shows                                           |
| ------------------ | ------------------------------------------------------- |
| Margin per product | what each product left, and its margin rate             |
| Best sellers       | the variants that sold the most pieces, and their share |
| Dead stock         | the batches that did not move for N days (30, 60 or 90) |
| Seasonal trends    | the sales month by month, and the season of the shop    |
| Forecast           | what the variants will sell in the next seven days      |

The numbers are computed by the app, in pure functions (`features/analytics/reports.ts`): the screen
asks the database for the rows of the period and gives them to the functions, which only group, sort
and add numbers. The words are added later, by the screen. Every day is read in **UTC**, so the
numbers do not change with the time zone of the phone.

**The margin** uses the **current** price and cost of the variant: the database does not keep the
price of the day of a sale, so a sale of last year is computed with today's price. The screen says it.
A product that sold nothing is left out: it has no margin to show.

**The dead stock** is a batch that still has pieces and whose last movement is older than N days — a
batch that never moved is dead too, and the screen shows how many days it has been waiting. The
quantity still on the shelf is valued at its purchase cost, so the biggest dead batches come first.

**The season** needs two years of history: a calendar month that appears once cannot show a season.
The factor of a month is its average over the years divided by the average month of the whole
history — a factor of two means the month sells twice as much as an average month. With less than
two years the screen says that there is not enough history, and invents no factor.

**The forecast** is simple, and the screen explains it in plain words: the average number of pieces
sold per day over the last **28 days**, multiplied by the seasonal factor of the current month, times
seven days. A variant that sold for less than 14 days is marked as "not enough history" and gets no
forecast.

A **count** movement is an absolute quantity, not a flow: it is left out of the totals, like a
reception or an adjustment.

### Manual test checklist

| #   | Case                        | What to do                              | Expected                                                        |
| --- | --------------------------- | --------------------------------------- | --------------------------------------------------------------- |
| 1   | The margin of a product     | Analytics → Margin, a period with sales | one line per product sold: revenue, cost, margin                |
| 2   | The margin rate             | a product sold at the price of its cost | a margin of 0 and a rate of 0 %                                 |
| 3   | A product that sold nothing | the same period                         | it is not in the list                                           |
| 4   | The best sellers            | Analytics → Best sellers                | the variants that sold the most, the most sold first            |
| 5   | The share of a variant      | two variants, one sold twice as much    | the share of the first is about twice the share of the second   |
| 6   | The dead stock              | Analytics → Dead stock, 30 days         | a batch that moved 40 days ago is listed, with its waiting days |
| 7   | A batch that never moved    | the same screen                         | it is listed too, with "never moved"                            |
| 8   | A batch with no pieces      | the same screen                         | it is not listed: there is nothing to sell                      |
| 9   | The season                  | Analytics → Seasonal trends, 2 years    | one factor per month, the busy month above 1                    |
| 10  | Not enough history          | a shop with one year of sales           | "not enough history", and no factor                             |
| 11  | The forecast                | Analytics → Forecast                    | the average per day, the seasonal factor, the 7-day forecast    |
| 12  | A young variant             | a variant that sold for 5 days          | marked as "not enough history"                                  |
| 13  | The period                  | change the period of the screen         | the numbers follow the period                                   |
| 14  | The language                | switch to Arabic                        | the screens are in Arabic, from right to left                   |

## The AI product ideas

The screen `app/ideas/index.tsx` asks a language model for the products the shop could add.

The Edge Function `product-ideas`:

- takes the **token of the signed in user**, never the service role key, so the Row Level Security of
  the database decides what it reads and what it writes;
- resolves the business **from the database**, never from the body of the request;
- reads the sales of the last 90 days and the 90 days before, and sends the model **only the
  categories and their counts**: no product name — the query does not even fetch it — no price, no
  name of the business, no customer;
- sends the **kinds of products** of the shop (its categories) as the niche;
- asks the model for JSON only, and checks the shape of the answer before storing anything;
- stores the suggestions in `product_ideas`, **never in the catalogue**;
- accepts 3 requests per user and 10 per business per hour.

The suggestions are **suggestions**: the screen says it, and only an owner can dismiss one. A
dismissed suggestion is remembered and is sent back to the model as "already suggested", so it never
comes back.

The language of the app is sent with the request, so the model answers in the language the shopkeeper
reads.

### The secrets of the function

The model is configured with the **secrets of the function**, never from the app:

```bash
supabase secrets set LLM_PROVIDER=openai-compatible
supabase secrets set LLM_BASE_URL=https://your-provider.example/v1
supabase secrets set LLM_MODEL=your-model-name
supabase secrets set LLM_API_KEY=your-key
```

`openai-compatible` speaks the protocol of MiniMax, OpenAI and OpenRouter: the call goes to
`<base>/chat/completions`. Without those secrets the function answers "not configured" and the app
says the AI is not configured on this project — nothing else changes.

### Deploying the function

```bash
supabase functions deploy product-ideas
```

The migration of the phase has to be applied **after review**, before the function can store a
suggestion:

```bash
supabase db push
```

### Manual test checklist

| #   | Case                       | What to do                                       | Expected                                                      |
| --- | -------------------------- | ------------------------------------------------ | ------------------------------------------------------------- |
| 1   | Ask for ideas              | Ideas → "Ask for new ideas"                      | the model answers, the suggestions appear with their reason   |
| 2   | The notice                 | the same screen                                  | "these are suggestions" is on the screen                      |
| 3   | Nothing is added           | after the suggestions                            | the catalogue is unchanged                                    |
| 4   | The dismissal              | as owner, "Dismiss"                              | the suggestion disappears, and it never comes back            |
| 5   | A member cannot dismiss    | sign in as a staff member                        | the Dismiss button is not there                               |
| 6   | The rate limit             | ask for ideas four times in a row                | "too many requests, try again in an hour"                     |
| 7   | The AI is not configured   | unset the secrets, then ask                      | "the AI is not configured on this project", nothing is stored |
| 8   | The language               | switch to Arabic, then ask                       | the suggestions are in Arabic                                 |
| 9   | The privacy                | read the request of the model in the logs        | categories and counts only: no product name, no price         |
| 10  | A model that answers badly | answer the model with something that is not JSON | "the model did not answer correctly", nothing is stored       |

## The tests and the quality of the app

Phase 7 is the phase of the proof: the critical paths are tested, and every screen is reviewed on
five axes — right-to-left, error and offline states, accessibility, performance, and the printed
HTML.

### The tests of the critical logic

| What                  | Where                                                      | What it proves                                                                                                                                       |
| --------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| The overwrite warning | `features/tags/decision.ts`, `tests/tag-overwrite.test.ts` | a sticker that holds something, or that is already linked, asks for a confirmation before the content is replaced; a locked sticker is never written |
| The stock maths       | `features/stock/math.ts`, `tests/stock-math.test.ts`       | the effect of a movement on the stock, the quantity of a batch after a movement, and the refusal of a sale that would empty the batch below zero     |
| The expiry            | `features/stock/expiry.ts`, `tests/expiry.test.ts`         | the rule of the expiry — the same as the one of the SQL view: expired, expiring within thirty days, and the rest                                     |
| The tenant isolation  | `supabase/tests/rls_isolation_test.sql` (pgTAP)            | a member of business A cannot read, write or dismiss anything of business B, and a staff member cannot dismiss a suggestion                          |
| The policies          | `tests/rls-policies.test.ts`                               | every tenant table has its Row Level Security, and no policy is open to `anon` or to `public`                                                        |

The last one is a guard on the **text** of the migrations: the real proof is the pgTAP file, which
runs on a real database (`supabase test db`).

**241 unit tests** run with `npm test`: the app (`tests/`) and the three Edge Functions
(`import-domain`, `stock-alerts`, `product-ideas`). The runner is `scripts/run-tests.mjs`: it gives the
test files to `node --test` **by name**, because the runner of Node 20 does not look for `.ts` files by
pattern, and `tsx` loads the TypeScript, because Node 20 cannot run a `.ts` file by itself (Node 22 can,
but only from 22.6 on). The same command runs on Node 20, 22 and 24; `package.json` declares
`"engines": { "node": ">=20.6.0" }`.

### What the review found

The whole report is in [docs/QUALITY_REVIEW.md](./docs/QUALITY_REVIEW.md) (54 findings). What was
fixed in this phase:

- **a write that failed was reported as a success** — the import and the product screen threw away
  the result of the write: the counter went up and the screen said "Saved" while nothing was saved.
  The result is checked now, and the counter is the number of products that were really written;
- **the technical messages reached the user** — ten screens showed the message of the database or of
  the network as it is. They show a translated sentence now: "the phone could not reach the server",
  or "something went wrong";
- **the dashboard said nothing when it failed** — a failed read left the numbers at zero, so the
  shopkeeper thought everything was fine while the phone was offline;
- **the chevrons pointed at nothing in Arabic** — the arrow of the rows and the triangle of the
  stocktake follow the direction of the language now;
- **the touch targets were too small** — the stepper of the labels, the check box of the review and
  the links of the cards reach 44 points now, and every control announces what it does;
- **the lists were mounted all at once** — the lists that grow with the shop are `FlatList`s now:
  only the visible rows are built;
- **the screen of a product read the whole catalogue** — it reads the product it shows and its
  variants now.

### The builds

The EAS configuration is in `eas.json`: a development build, a preview build (internal, an APK on
Android) and a production build (signed for the stores, the build number goes up by itself).

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile preview
npx eas-cli@latest build --platform all --profile production
```

The steps, the secrets, the channels of the updates and the way back are in
[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

### The privacy policy

The outline is in [docs/PRIVACY.md](./docs/PRIVACY.md): what the app collects, what it never
collects, the third parties (Supabase, Expo, the provider of the language model), and what exactly
the "AI product ideas" sends to the model. The parts that depend on the owner are marked with ⬜.

### Manual test checklist

| #   | Case                        | What to do                                    | Expected                                                                  |
| --- | --------------------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | The overwrite warning       | scan a sticker that already holds a URL       | the screen asks to confirm before the content is replaced                 |
| 2   | A locked sticker            | scan a sticker that was locked                | "this sticker is locked", nothing is written                              |
| 3   | The stock maths             | sell 100 pieces of a batch that holds 3       | refused before the request: "this movement would make the stock negative" |
| 4   | A sale that empties a batch | sell exactly the quantity of the batch        | accepted, the batch is empty                                              |
| 5   | The expiry                  | a batch that expired yesterday                | in the "expired" group, with the number of days                           |
| 6   | The expiry in Arabic        | the same screen in Arabic                     | the two groups, the same numbers                                          |
| 7   | The rules of the expiry     | a batch that expires in 31 days               | it is not in the "expiring soon" group                                    |
| 8   | A write that fails          | import a catalogue, then cut the connection   | the screen says what went wrong, the counter is the truth                 |
| 9   | The phone is offline        | turn the data off, then open the dashboard    | "the phone could not reach the server", and no false zero                 |
| 10  | A technical message         | the same, in a screen that reads the database | no English message reaches the user                                       |
| 11  | The touch targets           | the stepper of the labels, with a big font    | the target is 44 points, the text is not cut                              |
| 12  | The screen reader           | turn on the screen reader                     | every button and every field announces its name                           |
| 13  | The chevrons                | the dashboard in Arabic                       | the arrow points to the left                                              |
| 14  | A long list                 | a business with 300 products, the analytics   | the list scrolls smoothly, only the visible rows are built                |
| 15  | The screen of a product     | open a product of a big business              | it opens at once: only that product is read                               |

## Notes for this phase

- **The barcode is written by the app.** The Code 128 encoder is in the app, with the patterns of the
  standard: no barcode library ships inside the bundle. The unit tests read a barcode back from the
  SVG and check it against the table of the standard.
- **The spreadsheet is written by the app too.** An `.xlsx` is a ZIP of XML files: the app writes the
  ZIP (stored, not compressed) and the XML. No spreadsheet library ships inside the bundle.
- **One sheet, one table.** The PDF and the spreadsheet are written from the same report, so they
  always hold the same numbers in the same order.
- **The labels are printed, not shown.** The app draws the page and hands it to the printer of the
  device: there is no picture of a label in the app, the PDF is the preview.
- **The price keeps its currency.** The currency of the business is a code, and the number of
  decimals follows it: three for the dinar, two for the euro.
- **The quantity is never written directly.** Every operation writes one `stock_movement` and the
  trigger of the database updates the batch. The app cannot make the stock negative: the database
  refuses it.
- **The stocktake compares the stickers, not the pieces.** One sticker stands for a batch, not for
  one piece: the stocktake counts the stickers of each batch and compares them with the ones the
  database knows. The quantity is then corrected by a `count` movement.
- **The sales speed.** The reorder suggestion uses the sales of the last 30 days: the average
  daily sales give the number of days the current stock lasts, and the suggestion is the quantity
  that covers 30 more days. A variant that never sold anything is never suggested.
- **The alerts are sent once a day.** The Edge Function writes what it sent in `stock_alerts`, and
  the unique index of that table refuses the same alert twice on the same day.
- **The push token is never read by the app.** It is written once, when the dashboard opens, and
  the Edge Function is the only thing that reads it afterwards.
- **The push service of Expo.** No push SDK ships inside the app: the messages go through the
  public API of Expo, from the Edge Function. The optional `EXPO_ACCESS_TOKEN` only raises the
  quota.
- **A simulator has no push token.** `expo-device` tells a simulator from a real phone, so the app
  does not try to register anything on a simulator.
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
- **The margin uses today's price.** The database does not keep the price of the day of a sale, so
  the margin of a sale of last year is computed with the price and the cost of today. The screen
  says it.
- **A count is not a flow.** A count movement is an absolute quantity, not a movement of stock: it is
  left out of the totals of the analytics, like a reception or an adjustment.
- **The season needs two years.** The factor of a calendar month is its average over the years of
  the history; a month that appears once cannot show a season. Without two years the screen says
  that there is not enough history, and invents no factor.
- **The forecast is a moving average.** The average of the pieces sold per day over the last 28
  days, times the seasonal factor of the current month, times seven days. The screen explains it in
  plain words, and marks the variants with too little history.
- **The days are read in UTC.** The day of a movement is the `YYYY-MM-DD` part of its date, so the
  numbers of the analytics never change with the time zone of the phone.
- **The analytics are computed by the app.** They are pure functions over the rows of the movements
  (`features/analytics/reports.ts`): the screens ask the database for the rows and the functions only
  group, sort and add numbers, so they can be tested without a database.
- **The AI sends no product name.** The query of the movements of the function does not even fetch
  the names: only the categories, their counts, their share and their trend reach the model.
- **The AI only suggests.** The function writes in `product_ideas` and never in the catalogue. The
  owner dismisses what they do not want, and a dismissed suggestion is sent back to the model as
  "already suggested", so it never comes back.
- **The key of the model stays on the server.** The secrets of the function hold the provider, the
  base URL, the model and the key. The app never sees them, and the app never sends them.
- **The tests of the critical logic.** The overwrite warning, the stock maths, the expiry and the
  tenant isolation are tested: they are the rules that cost money when they are wrong.
- **The screens are reviewed, not only written.** Every screen was read on five axes (right-to-left,
  errors and offline states, accessibility, performance, printed HTML). The report and the list of
  what is left are in `docs/QUALITY_REVIEW.md`.
- **The user never reads a technical message.** The messages of the database and of the network are
  translated into a sentence the shopkeeper can act on. The detail stays in the logs.
- **A failed write is never a success.** Every write checks its result: the counter of the import
  is the number of products that were really written.
- **The lists that grow are `FlatList`s.** A shop with hundreds of products does not mount every
  row at once.
- **The direction follows the language.** The arrows and the triangles follow the direction of the
  app, like the layout does.

### When a new build is needed

- **JS only** (screens, i18n, lib): a Metro reload is enough, `npm start` picks it up.
- **`app.json` changed** (config plugins, permissions, bundle id): the native project changes, so
  the app has to be rebuilt:

```bash
eas build --profile development --platform android   # or: npx expo run:android
```

> **Phase 4 changed `app.json`**: the config plugin of `expo-notifications` was added (the
> permission of the notifications on Android and the channel of the alerts). The push
> notifications need a **new development build**: a Metro reload is not enough.
>
> **Phase 5 changed `app.json`**: the config plugin of `expo-sharing` was added (the file provider
> that Android needs to share a file with another application). The printing and the sharing need a
> **new development build** too.
>
> **Phase 7 changed `app.json`**: the `runtimeVersion` (the version of the JavaScript that the
> updates of `expo-updates` may replace), the `buildNumber` and the `versionCode` were added. A
> release build carries them; the JavaScript itself still only needs a Metro reload.

A language switch reloads the app at runtime: expo-updates on an EAS build, the dev client
reload in a local development build (expo-updates is disabled there).

## Licenses

Only permissive licenses are allowed in the dependency tree (MIT, Apache-2.0, BSD, ISC). Every
dependency, its license and why we use it is listed in
[THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md), which is updated at the end of each phase.
`npm run licenses:check:bundle` builds the app bundle and proves that nothing outside the
allowlist ships to the user.

## Not built yet (Phase 8+)

The **offline queue** and the synchronisation of the scans: a scan made without a connection is lost
today, and the app says so. The stock locations (the batches exist, but no screen chooses a place
yet), the product images (only their address is stored for now), the purchase orders, a public page
of the product that the QR code of a label could point to, and the PDF invoices.

## References

Reference only, no code copied:

- [InvenTree](https://github.com/InvenTree/InvenTree) (MIT) — stock location, batch and stock movement data model
- [Open Food Facts](https://world.openfoodfacts.org/) (ODbL) — food product lookup API
- [React Native NFC ReWriter](https://github.com/wiktornowicki/NfcReactNative) (MIT) — NFC read/write patterns
- ISO/IEC 15417 — the symbol table of the Code 128 barcode (the factual data of the standard)

Check each license before reusing any code from these projects.
