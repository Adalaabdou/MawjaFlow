# Quality review of the screens — Phase 7

An independent audit of the 24 screens, of the shared components (`features/ui/`), of the
theme (`lib/theme.ts`) and of the printed HTML (`features/labels/sheet.ts`,
`features/exports/pdf.ts`), on five axes: right-to-left, error and offline states,
accessibility, performance, and the print/export HTML.

**Snapshot:** 21/12/2026, 20:15 (branch `phase-7`).

**How to read this report.** The code was being edited by another agent while the audit
ran (81 files changed in the two hours before the snapshot). Every line reference below
is the state at the snapshot. Where a finding was already being fixed while the audit
ran, it is marked **already being fixed** — the fix pattern exists in
`features/ui/errorMessage.ts` and `features/ui/TextField.tsx`, and the remaining work is
to apply it, not to invent it.

## Summary

| Axis                   | Findings | High   | Medium | Low    |
| ---------------------- | -------- | ------ | ------ | ------ |
| 1. Right-to-left       | 3        | 0      | 3      | 0      |
| 2. Error and offline   | 16       | 6      | 7      | 3      |
| 3. Accessibility       | 14       | 0      | 9      | 5      |
| 4. Performance         | 17       | 8      | 6      | 3      |
| 5. Print / export HTML | 4        | 0      | 1      | 3      |
| **Total**              | **54**   | **14** | **26** | **14** |

The three that matter most:

1. **ERR-11 / ERR-12 — a write that failed is reported as a success.**
   `app/import.tsx:203, 217, 233` and `app/product/[id].tsx:190` discard the result of
   the write. The counter goes up and the screen says "Saved" while nothing was saved.
   This is the only class of finding that loses data without a trace.
2. **PERF-1 … PERF-8 — the lists are built with `.map()` inside a `ScrollView`.**
   Every list that grows with the size of the business renders all its rows at once:
   `app/stock/thresholds.tsx:152` mounts one input per variant, `app/stock/expiry.tsx:113`
   one card per batch, `app/labels/index.tsx:239` one row per product, and so on. On a
   shop with a few hundred products the screen is unusable and the memory grows.
3. **ERR-1 — the raw database message reaches the user on six screens.**
   `features/analytics/useAnalytics.ts:63, 73, 83` puts the PostgREST text ("relation
   … does not exist", "Failed to fetch") in the state and the six analytics screens
   render it as is. Three screens of the same kind remain (`app/stock/expiry.tsx:41`,
   `app/exports/index.tsx:172`, `features/nfc/components/NfcStatusCard.tsx:51`).

**The audit of the parent is confirmed.** There is no physical left/right property
anywhere in `app/`, `features/`, `lib/` and `i18n/`. The whole repository was searched
(`scripts/`, `supabase/` and `tests/` included): the only one is the CSS rule
`margin-right: 2mm` of `features/labels/sheet.ts:108`. Nothing contradicts it.

---

## Axis 1 — Right-to-left (Arabic)

The rule of the project: the direction follows the **app language only**, and the layout
uses **logical** properties only.

| #     | Screen or file                                          | Line                                                                         | What is wrong                                                                                                                                                                | Severity | The fix to apply                                                                                 |
| ----- | ------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| RTL-1 | `features/labels/sheet.ts`                              | 108                                                                          | `.field { margin-right: 2mm; }` — the only physical left/right property of the repository. In Arabic the gap between two fields of a label lands on the wrong side.          | medium   | `margin-inline-end: 2mm;`                                                                        |
| RTL-2 | `app/home.tsx`, `app/products.tsx`, `app/tag/index.tsx` | `home.tsx:178`, `products.tsx:162`, `tag/index.tsx:436`, `tag/index.tsx:474` | The chevron `›` always points right. React Native mirrors the row in Arabic, so the chevron ends up on the **left** of the row and still points right: it points at nothing. | medium   | Read `I18nManager.isRTL` and render `‹`, or mirror the glyph with `transform: [{ scaleX: -1 }]`. |
| RTL-3 | `app/stock/stocktake.tsx`                               | 331                                                                          | `▸` (collapsed) points right; in Arabic it has to point left (`◂`). The `▾` of the expanded state is direction-neutral and is fine.                                          | medium   | Same: pick the glyph from `I18nManager.isRTL`.                                                   |

---

## Axis 2 — Error and offline states

The app has **no offline queue yet**: nothing below asks for one. Every screen must
fail gracefully — a translated sentence, never a technical message, and never silence.

| #      | Screen or file                                                                                                                                          | Line                                                                                                                                                            | What is wrong                                                                                                                                                                                               | Severity | The fix to apply                                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ERR-1  | `features/analytics/useAnalytics.ts` → `app/analytics/index.tsx`, `margin.tsx`, `best-sellers.tsx`, `dead-stock.tsx`, `seasonality.tsx`, `forecast.tsx` | `useAnalytics.ts:63, 73, 83`; rendered at `index.tsx:118`, `margin.tsx:75`, `best-sellers.tsx:74`, `dead-stock.tsx:70`, `seasonality.tsx:61`, `forecast.tsx:55` | The raw PostgREST message goes into the state and is rendered as is: the shopkeeper reads "relation public.variant_stock_summary does not exist" or "Failed to fetch".                                      | high     | `setError(friendlyError(catalogue.error, t))` — the helper already exists in `features/ui/errorMessage.ts:63`, the three keys `common.errors.network` / `common.errors.generic` are already in the three locales. |
| ERR-2  | `app/stock/expiry.tsx`                                                                                                                                  | 41 (rendered at 99)                                                                                                                                             | Same raw message: `batches.error` is put in the state and rendered.                                                                                                                                         | high     | `friendlyError(batches.error, t)`.                                                                                                                                                                                |
| ERR-3  | `app/exports/index.tsx`                                                                                                                                 | 172 (rendered at 242)                                                                                                                                           | The "sales" branch of `buildReport` still sets the raw message; the three other branches were converted at 122, 138 and 154.                                                                                | high     | `friendlyError(error, t)` at 172.                                                                                                                                                                                 |
| ERR-4  | `features/nfc/components/NfcStatusCard.tsx`                                                                                                             | 51 (the message comes from `features/nfc/useNfcSupport.ts:51`)                                                                                                  | The raw message of the native exception is shown to the user, next to the translated status.                                                                                                                | high     | Keep only the status code in the state and show `t('nfc.error')`; the detail belongs to the logs.                                                                                                                 |
| ERR-5  | `app/stock/index.tsx`                                                                                                                                   | 65-69                                                                                                                                                           | The error of **both** queries is thrown away: a failed load leaves an empty screen with no message at all — the user cannot tell an empty stock from a failed read.                                         | high     | `setError(friendlyError(summary.error, t))` and render it, like `app/stock/reorder.tsx:46` already does.                                                                                                          |
| ERR-6  | `app/home.tsx`                                                                                                                                          | 52-64 (the call at 69)                                                                                                                                          | The load has no `try`/`catch` and no error state at all. A failed query leaves the dashboard showing zeros, and the promise rejection is unhandled (`void load()`).                                         | high     | Add an error state, catch the rejection, and show `t('common.errors.generic')`.                                                                                                                                   |
| ERR-7  | `app/tag/index.tsx`, `app/tag/inspect.tsx`, `app/stock/stocktake.tsx`                                                                                   | `tag/index.tsx:115-117`, `tag/inspect.tsx:62-64`, `stocktake.tsx:70-74`                                                                                         | The error of the catalogue read is discarded. The screen shows an empty list ("no product", "no batch") instead of saying the read failed.                                                                  | medium   | `friendlyError` + render it, as `app/ideas/index.tsx:64` already does.                                                                                                                                            |
| ERR-8  | `app/exports/index.tsx`                                                                                                                                 | 188                                                                                                                                                             | `await buildReport()` sits **outside** the `try`/`catch` that starts at 197. If it rejects, `setBusy(false)` (233) never runs: the button stays spinning for ever and the rejection is unhandled.           | medium   | Move the call inside the `try`, or wrap the body in `try { … } finally { setBusy(false) }`.                                                                                                                       |
| ERR-9  | `app/import.tsx`                                                                                                                                        | 116-129                                                                                                                                                         | The polling interval is cleared at 128 only on the happy path. If `callImportFunction` rejects, the timer leaks (it keeps polling a dead request for ever) and `setBusy(false)` never runs.                 | medium   | `try { … } finally { clearInterval(timer); setBusy(false); }`.                                                                                                                                                    |
| ERR-10 | `app/import.tsx`                                                                                                                                        | 66-73                                                                                                                                                           | `void (async () => …)()` has no `catch`: an unhandled rejection, and `current.error` is ignored, so a failed read leaves the domain field empty with no word.                                               | medium   | Catch it and set the error state.                                                                                                                                                                                 |
| ERR-11 | `app/import.tsx`                                                                                                                                        | 203, 217, 233                                                                                                                                                   | The results of `updateProduct`, `saveVariants` and of the `import_jobs` update are discarded. `saved += 1` runs anyway: the screen says "saved" and the count is right while the product was never written. | high     | Check every result and stop on the first error, or collect the failures and report them.                                                                                                                          |
| ERR-12 | `app/product/[id].tsx`                                                                                                                                  | 190                                                                                                                                                             | The result of `deleteVariants` is discarded: a variant the user removed stays in the database and the screen says "Saved".                                                                                  | high     | Check the result and show a translated message on failure.                                                                                                                                                        |
| ERR-13 | `app/product/[id].tsx`, `app/tag/index.tsx`, `app/stock/index.tsx`, `app/stock/thresholds.tsx`, `app/stock/stocktake.tsx`, `app/ideas/index.tsx`        | `product/[id].tsx:211`, `tag/index.tsx:241`, `stock/index.tsx:199`, `thresholds.tsx:137`, `stocktake.tsx:243`, `ideas/index.tsx:101`                            | The list is refreshed after every write, but a **failed** refresh keeps the old rows on screen with no word: the list is stale and looks fresh.                                                             | medium   | On a failed refresh, keep the old list **and** show the error, or mark the list as outdated.                                                                                                                      |
| ERR-14 | `app/tag/inspect.tsx`                                                                                                                                   | 170-186                                                                                                                                                         | The `catch` around `lockTag` swallows every code that is not `write_failed`/`read_only` and falls through to "locked in the app only": a real failure is reported as a success.                             | medium   | Handle the other codes with `t(tagErrorKey(code))` and keep the notice only for the two expected codes.                                                                                                           |
| ERR-15 | `app/import.tsx`, `app/exports/index.tsx`                                                                                                               | `import.tsx:186, 214`, `exports/index.tsx:230`                                                                                                                  | `catch { setError(t('…')) }` — the real cause is lost and nothing is logged.                                                                                                                                | low      | `catch (cause) { console.warn('[MawjaFlow]', cause); setError(t('…')); }`                                                                                                                                         |
| ERR-16 | `app/product/[id].tsx`                                                                                                                                  | 246-254                                                                                                                                                         | When the product is not found the screen shows one line of text and no way to go back.                                                                                                                      | low      | Add a back button (`router.back()`).                                                                                                                                                                              |

**Checked, no finding:** the screens that already fail gracefully. `app/products.tsx:41`,
`app/stock/reorder.tsx:46`, `app/stock/thresholds.tsx:60`, `app/ideas/index.tsx:64`,
`app/labels/index.tsx:56, 85`, `app/product/[id].tsx:97, 158, 180, 208, 226` and the three
branches of `app/exports/index.tsx:122, 138, 154` use `friendlyError` and are fine. The
authentication errors are translated (`features/auth/AuthProvider.tsx:42-61` maps the
message to a code, `app/sign-in.tsx:73` and `app/sign-up.tsx:94` translate the code). The
scan errors are translated (`features/tags/errorKeys.ts:9-51`).

**Note on the loading states.** The queries of the app return `{ rows, error }` and never
throw for a PostgREST error, so `setLoading(false)` **is** reached on the ordinary error
path. The "loading for ever" risk (ERR-8, ERR-9) is limited to a promise that rejects —
a mapping that throws, or a client that could not be built — and it is a real risk
because these are the only two places where the busy flag is not in a `finally`.

---

## Axis 3 — Accessibility

| #       | Screen or file                              | Line                                                                                                                                        | What is wrong                                                                                                                                                                                           | Severity | The fix to apply                                                                                                    |
| ------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| A11Y-1  | `app/import.tsx`                            | 333-347                                                                                                                                     | The "select all" and "deselect all" `Pressable` have **no `accessibilityRole`**. They are the only two controls of the app without one.                                                                 | medium   | `accessibilityRole="button"`.                                                                                       |
| A11Y-2  | `app/import.tsx`                            | 358-365 (style at 547-555)                                                                                                                  | The checkbox of each row of the review is 24×24 (`styles.checkbox`) — below the 44×44 target.                                                                                                           | medium   | `hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}`, or a 44×44 box around the 24×24 mark.                     |
| A11Y-3  | `app/labels/index.tsx`                      | 308-344 (style at 446-453)                                                                                                                  | The four `−`/`+` stepper buttons are 36×36 and have no `accessibilityLabel`: the screen reader says only "minus"/"plus", not what they change.                                                          | medium   | 44×44 **and** `accessibilityLabel` (e.g. `t('labels.columns')` + " −").                                             |
| A11Y-4  | `app/labels/index.tsx`                      | 349-358                                                                                                                                     | The quantity `TextInput` has no `accessibilityLabel` and the visible label (`styles.rowLabel`, 350) is not associated with it.                                                                          | medium   | `accessibilityLabel={t('labels.quantity')}` (the `TextField` component does it, this raw `TextInput` does not).     |
| A11Y-5  | `app/product/[id].tsx`                      | 335-337                                                                                                                                     | "Remove the variant" is a bare `Text` (fontSize 13) inside a `Pressable`: the target is about 15 pt high.                                                                                               | medium   | Put the padding and a `minHeight: 44` on the `Pressable`.                                                           |
| A11Y-6  | `app/analytics/index.tsx`                   | 127-133                                                                                                                                     | The "open" link of every card is a `Text` with an `onPress` and no padding: the target is about 18 pt high.                                                                                             | medium   | Use a `Pressable` with `minHeight: 44`.                                                                             |
| A11Y-7  | `features/nfc/components/NfcStatusCard.tsx` | 53 (style at 89-96)                                                                                                                         | The "check again" button is `paddingVertical: spacing.sm` (8) around a 14 pt label — about 33 pt high, below 44.                                                                                        | medium   | `minHeight: 44` on `styles.button`.                                                                                 |
| A11Y-8  | `app/stock/stocktake.tsx`                   | 326-334                                                                                                                                     | The disclosure of the missing batches announces a triangle character: no `accessibilityLabel`, and the expanded state is not announced.                                                                 | medium   | `accessibilityLabel={t('stocktake.missingTitle', { count })}` and `accessibilityState={{ expanded: showMissing }}`. |
| A11Y-9  | `app/product/[id].tsx`                      | 328-332                                                                                                                                     | The **barcode** field is labelled `t('products.sku')` = "SKU" and edits `draft.barcode`. There is no `products.barcode` key in the three locales, so the screen reader announces "SKU" for the barcode. | medium   | Add `products.barcode` to `i18n/locales/{en,fr,ar}.ts` and use it here.                                             |
| A11Y-10 | every error and notice of the app           | `home.tsx:246`, `products.tsx:122`, `import.tsx:284, 468`, `exports/index.tsx:242`, `ideas/index.tsx:133`, `stock/*.tsx`, `analytics/*.tsx` | No `accessibilityLiveRegion`: the screen reader never announces an error that appears after the tap. The `TextField` error got one (`features/ui/TextField.tsx:36`), the other error texts did not.     | medium   | `accessibilityLiveRegion="polite"` on the `Text` of every error and notice.                                         |
| A11Y-11 | `app/exports/index.tsx`                     | 248-256, 283-291                                                                                                                            | The report kind and the file format are announced as plain buttons and the **selected** one is not announced. The other screens of the app use `radio` + `accessibilityState={{ selected }}`.           | low      | `accessibilityRole="radio"` and `accessibilityState={{ selected: entry === kind }}`.                                |
| A11Y-12 | `app/ideas/index.tsx`                       | 137-140                                                                                                                                     | `title={busy ? t('ideas.asking') : t('ideas.ask')}` with `loading={busy}`: the spinner replaces the title, so `ideas.asking` is never shown and the translation is dead.                                | low      | Keep the title and put the spinner next to it.                                                                      |
| A11Y-13 | `app/stock/thresholds.tsx`                  | 165-169                                                                                                                                     | Every row has a "save" button that shares the single `busy` flag: saving one row puts **all** the buttons of the list in the busy state and announces `busy` on all of them.                            | low      | One busy id per row (`busyId`), so only the row that is saving is busy.                                             |
| A11Y-14 | `app/analytics/dead-stock.tsx`              | 83-85                                                                                                                                       | The total of the dead stock is written in red and nothing says it is a problem: the colour is the only signal.                                                                                          | low      | Add a word ("at risk") next to the number, or an icon with a label.                                                 |

**Checked, no finding:** `features/ui/TextField.tsx:28-38` — the input announces
`accessibilityLabel={label}` (the same string as the visible label), the hint with
`accessibilityHint`, and the error with `accessibilityLiveRegion="polite"`.
`features/ui/PrimaryButton.tsx:21-24` — `accessibilityRole="button"`,
`accessibilityLabel={title}` and `accessibilityState={{ disabled, busy }}`. Every other
`Pressable` of the app has an `accessibilityRole`; the radio groups
(`app/onboarding.tsx:91`, `app/stock/index.tsx:225`, `app/import.tsx:446`,
`i18n/components/LanguageSwitcher.tsx:47`) and the checkboxes
(`app/products.tsx:96`, `app/import.tsx:271, 360`) announce their state. No style has a
fixed height that contains text (the only fixed heights are the 24 px checkbox, the 36 px
stepper and the 12 px NFC dot), so a big font never clips a line; there is no
`numberOfLines` anywhere in the app and the smallest font is 12.

---

## Axis 4 — Performance

| #       | Screen or file                                                                                                              | Line                                                                                                                       | What is wrong                                                                                                                                                                                                                | Severity | The fix to apply                                                                                                                        |
| ------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| PERF-1  | `app/stock/thresholds.tsx`                                                                                                  | 152                                                                                                                        | `rows.map` inside a `ScrollView`: one card **and one `TextField`** per variant of the business. The most expensive list of the app — every row mounts an input.                                                              | high     | `FlatList` with `keyExtractor={(row) => row.variant_id}`.                                                                               |
| PERF-2  | `app/stock/expiry.tsx`                                                                                                      | 113, 122                                                                                                                   | `expired.map` / `expiring.map` inside a `ScrollView`: one card per batch.                                                                                                                                                    | high     | `SectionList` with the two sections (`expired`, `expiring`).                                                                            |
| PERF-3  | `app/stock/reorder.tsx`                                                                                                     | 117                                                                                                                        | `suggestions.map` inside a `ScrollView`: one card per variant that has to be ordered.                                                                                                                                        | high     | `FlatList`.                                                                                                                             |
| PERF-4  | `app/labels/index.tsx`                                                                                                      | 239                                                                                                                        | `catalogue.products.map` inside a `ScrollView`: one row per product of the business.                                                                                                                                         | high     | `FlatList`.                                                                                                                             |
| PERF-5  | `app/tag/index.tsx`                                                                                                         | 419                                                                                                                        | `products.map` inside a `ScrollView`: one row per product.                                                                                                                                                                   | high     | `FlatList` (the step machine stays a `ScrollView`).                                                                                     |
| PERF-6  | `app/import.tsx`                                                                                                            | 349                                                                                                                        | `review.map` inside a `ScrollView`: one card per imported product, and an import can return hundreds.                                                                                                                        | high     | `FlatList`, keeping the expanded row as the expanded state.                                                                             |
| PERF-7  | `app/analytics/margin.tsx`, `best-sellers.tsx`, `dead-stock.tsx`, `forecast.tsx`                                            | `margin.tsx:85`, `best-sellers.tsx:84`, `dead-stock.tsx:90`, `forecast.tsx:64`                                             | One card per product, per variant or per batch, inside a `ScrollView`.                                                                                                                                                       | high     | `FlatList`.                                                                                                                             |
| PERF-8  | `app/product/[id].tsx`                                                                                                      | 86-88                                                                                                                      | To show **one** product, the screen loads the whole catalogue (every product and every variant of the business) and then filters it in memory.                                                                               | high     | A query on the product id and its variants.                                                                                             |
| PERF-9  | `app/stock/index.tsx`, `app/stock/expiry.tsx`, `app/stock/stocktake.tsx`, `app/home.tsx`                                    | `stock/index.tsx:65-66`, `expiry.tsx:36-37`, `stocktake.tsx:70-71`, `home.tsx:57-59`                                       | Two or three queries awaited one after the other although they do not depend on each other.                                                                                                                                  | medium   | `Promise.all([…])` — the pattern is **already applied** in `app/stock/reorder.tsx:39-42` and `app/stock/thresholds.tsx:45-48`; copy it. |
| PERF-10 | `features/analytics/useAnalytics.ts`                                                                                        | 60, 69, 79                                                                                                                 | The catalogue, the sales and the batches are awaited one after the other.                                                                                                                                                    | medium   | `Promise.all` of the three, with the errors collected afterwards.                                                                       |
| PERF-11 | `app/import.tsx`                                                                                                            | 140 and 182                                                                                                                | `fetchCatalogue` is called **twice** for the same import: once to find the matches, once to save.                                                                                                                            | medium   | Keep the catalogue in a state between the two steps.                                                                                    |
| PERF-12 | `app/home.tsx`                                                                                                              | 105-108, 118-126, 129-137                                                                                                  | Four filters, a sort and a `slice` are computed on every render, and `productNameOf` does two `find` over the catalogue for each of the three suggestions.                                                                   | medium   | `useMemo` for the counts and the suggestions; a `Map` of the variants by product for the names.                                         |
| PERF-13 | `app/products.tsx`                                                                                                          | 53-62, 66-75, 136-137                                                                                                      | The search filter is recomputed on every render, and `renderItem` calls `variantsOf()` and then `firstPrice()` — each one filters the **whole** variants array, so the row cost is O(variants) and it is paid twice per row. | medium   | `useMemo` for the filter, and a `Map<productId, VariantRow[]>` built once.                                                              |
| PERF-14 | `app/tag/index.tsx`                                                                                                         | 129-131, 383-388                                                                                                           | Three `find`/`filter` over the catalogue on every render, plus the search filter.                                                                                                                                            | medium   | `useMemo`.                                                                                                                              |
| PERF-15 | `features/products/queries.ts`, `features/stock/queries.ts`, `features/analytics/queries.ts`, `features/exports/queries.ts` | `products/queries.ts:47-78`, `stock/queries.ts:83-94, 102-114`, `analytics/queries.ts:106-122`, `exports/queries.ts:70-77` | `fetchCatalogue`, `fetchStockSummary`, `fetchExpiringBatches`, `fetchAnalyticsBatches` and the batches of the export read **every** row of the business: no `limit`, no `range`.                                             | medium   | A limit and a range, as `fetchAnalyticsSales` already does (`features/analytics/queries.ts:60-96`, `PAGE_SIZE = 1000`).                 |
| PERF-16 | `app/exports/index.tsx`, `app/analytics/index.tsx`, `app/analytics/dead-stock.tsx`                                          | `exports/index.tsx:75-104`, `analytics/index.tsx:79-110`, `dead-stock.tsx:45`                                              | The `headers`/`titles`/`subtitles` objects, the `cards` array and the `reduce` of the total are rebuilt on every render.                                                                                                     | low      | `useMemo`.                                                                                                                              |
| PERF-17 | `app/exports/index.tsx`, `app/ideas/index.tsx`, `app/analytics/margin.tsx`, `best-sellers.tsx`                              | `exports/index.tsx:184, 297`, `ideas/index.tsx:103, 159`, `margin.tsx:67`, `best-sellers.tsx:66`                           | The handlers passed to the components are rebuilt on every render (`onPress={() => void onGenerate()}`, the `onChange` of the `PeriodPicker`).                                                                               | low      | `useCallback` for the handlers that are passed down.                                                                                    |

---

## Axis 5 — The print / export HTML

| #       | Screen or file                 | Line                              | What is wrong                                                                                                                                                                                                        | Severity | The fix to apply                                                                                                                          |
| ------- | ------------------------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| PRINT-1 | `features/labels/sheet.ts`     | 108                               | The only physical margin of the printed HTML: the gap between two fields is always on the right, so in Arabic it lands on the wrong side of the value.                                                               | medium   | `margin-inline-end: 2mm;` (the same finding as RTL-1).                                                                                    |
| PRINT-2 | `features/labels/sheet.ts`     | 77-85, 93-98                      | The name of the product is clipped with `overflow: hidden` and no ellipsis when it is too long: the shopkeeper gets a label with a truncated name and no way to know it.                                             | low      | A second line, or a smaller font, or an ellipsis that tells the name is cut.                                                              |
| PRINT-3 | `lib/html.ts` + `lib/money.ts` | `html.ts:21-27`, `money.ts:28-30` | The numbers of the PDF and of the labels are written with a dot in the three languages ("12.500 TND"); the French and the Arabic conventions use a comma. The docstring of `formatMoney` says the dot is deliberate. | low      | Keep it for now — the accountant of the shop reads it that way — but a number formatted from the locale is the right thing in the export. |
| PRINT-4 | `features/exports/pdf.ts`      | 38-52                             | `ReportColumn.width` is never used in the HTML: the browser lays the columns out by itself and the numeric columns can be squeezed on a wide table.                                                                  | low      | Use the width in a `<colgroup>` or as a `width` on the `th`.                                                                              |

---

## Deferred

Deliberately left for a later phase, and not counted as a defect above:

- **The offline queue and the synchronisation of the scans.** A scan made without a
  connection is lost: `app/stock/index.tsx:174-182` and `app/tag/index.tsx:249-366` write
  straight to the database. The queue and the replay belong to a later phase. What this
  phase owes the user is only that the failure is **visible and translated** — which is
  what ERR-5, ERR-6, ERR-7 and ERR-13 ask for.
- **The pagination of the big queries.** Only the analytics sales are paginated today
  (`features/analytics/queries.ts:60-96`). Paginating the catalogue and the stock
  summary needs a cursor on the views of the database, which is a migration. PERF-1 to
  PERF-8 (the `FlatList` work) is the first half of the answer; the pagination is the
  second half.
- **The dark mode and the real theme layer.** `lib/theme.ts:1-3` says it is out of scope
  until a real theme layer exists. The hardcoded colours that will have to move:
  `app/labels/index.tsx:418`, `app/exports/index.tsx:340`, `app/ideas/index.tsx:185`,
  `app/analytics/dead-stock.tsx:170`.
- **The mirroring of the icons.** The app has no icon library yet: the only direction
  sensitive glyphs are the text ones (RTL-2, RTL-3). When the icons arrive, they will
  have to be mirrored too.
- **The localisation of the numbers** (PRINT-3) and of the currency, which is written
  after the amount in every language (`lib/money.ts:28-30`).

---

## Checked and correct

Verified, so that the parent does not redo the work:

- **The physical properties.** There is **no** `marginLeft`, `marginRight`, `paddingLeft`,
  `paddingRight`, `borderLeft`, `borderRight`, `left`, `right`,
  `textAlign: 'left' | 'right'`, `flexDirection: 'row-reverse'` or `writingDirection`
  anywhere in `app/`, `features/`, `lib/` or `i18n/`. The whole repository was searched
  (including `scripts/`, `supabase/` and `tests/`): the only physical left/right property
  is `margin-right: 2mm` at `features/labels/sheet.ts:108` (RTL-1 / PRINT-1). The parent
  audit is **confirmed**, and nothing contradicts it.
- **The direction follows the app language only.** `i18n/languages.ts:45-54`
  (`applyLayoutDirection`) uses `allowRTL` **and** `forceRTL`, and the language comes
  from the storage or from the device (`app/_layout.tsx:29-41`); the device locale never
  decides the direction by itself.
- **The `flexDirection: 'row'` + `justifyContent: 'space-between'` pattern is correct.**
  The label is the first child and the value the second, so React Native puts the label
  on the right and the value on the left in Arabic — the reading order of Arabic. The
  value carries `textAlign: 'end'`, which resolves to the left in Arabic
  (`app/stock/reorder.tsx:200`, `app/analytics/margin.tsx:170`,
  `app/analytics/best-sellers.tsx:157`, `app/analytics/dead-stock.tsx:190`,
  `app/analytics/seasonality.tsx:146`, `app/analytics/forecast.tsx:155`). The pair is
  right; it is the pattern to copy, not to change.
- **The printed HTML honours the direction.** `dir="rtl"` is written from
  `isRtlLanguage(i18n.language)` — the app language, never the device language:
  `app/labels/index.tsx:167` → `features/labels/sheet.ts:160-163`, and
  `app/exports/index.tsx:72` → `features/exports/pdf.ts:36, 64`.
- **The table of the PDF report is readable in Arabic.** The columns are written in the
  DOM order and the browser puts the first column on the right in RTL, which is the
  reading order of Arabic; the numbers are aligned with `text-align: end`
  (`features/exports/pdf.ts:77`), i.e. the left in Arabic — exactly what the comment of
  the module says (`features/exports/pdf.ts:8-9`). The header repeats on every page
  (`features/exports/pdf.ts:73`).
- **The layout of the label sheet follows the direction.** `flex-direction: row`
  (`features/labels/sheet.ts:79`) follows the writing direction, so the codes panel (the
  last child) lands on the left in Arabic — the correct trailing side. The key and the
  value of a field (`features/labels/label.ts:129-132`) are inline, so the key is read
  first (right) and the value after it (left).
- **The wrapping rows keep their order in Arabic.** The rows with
  `flexWrap: 'wrap'` (`app/home.tsx:308-311`, `app/import.tsx:594-598`,
  `app/analytics/dead-stock.tsx:157-160`) put the first child first, which is the
  right in Arabic.
- **The text is never truncated and never too small.** There is no `numberOfLines`
  anywhere in the app, no `ellipsizeMode` is needed, the smallest font is 12
  (`app/analytics/forecast.tsx:138` and the hints), and no style sets a fixed height
  that contains text — the only fixed heights are the 24 px checkbox, the 36 px stepper
  and the 12 px NFC dot.
- **The status is never a colour alone**, except A11Y-14: the NFC dot is accompanied by
  a word (`features/nfc/components/NfcStatusCard.tsx:25-48`), the checkboxes carry a
  `✓` mark, the expiry lines carry their status in words
  (`app/stock/expiry.tsx:85-89`).
- **The shared components are in good shape.** `features/ui/PrimaryButton.tsx` announces
  its role, its name and its busy/disabled state. `features/ui/TextField.tsx` announces
  the label that is visible, the hint and the error. `features/ui/PeriodPicker.tsx` has
  one dead style (`styles.error`, 43-46) that no longer has a use — the error is now
  carried by the `TextField` of the first date.
- **The queries that are paginated:** the sales of the analytics
  (`features/analytics/queries.ts:60-96`, `PAGE_SIZE = 1000`) and the movements and the
  sales of the exports (`features/exports/queries.ts:206-252, 272-313`). The others are
  not (PERF-15).
- **The same rows are read twice in only one place** (PERF-11, the import).
- **The auth and the scan errors never reach the user raw**, they are translated
  (`features/auth/AuthProvider.tsx:42-61`, `features/tags/errorKeys.ts:9-51`).
