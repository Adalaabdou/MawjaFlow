# Third party licenses

MawjaFlow is a commercial SaaS, so the dependency tree has to stay permissively licensed.

**Policy**

- Allowed without asking: **MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD**.
- Anything else (GPL, AGPL, LGPL, MPL, ODbL, Creative Commons, unknown) needs explicit approval
  **before** it is added, and it has to be listed in this file.
- No secret or paid service is bundled into the app. Only its public API is called.
- This file is updated at the end of every phase.

**How to check**

```bash
npm run licenses:check          # audit the installed dependency tree
npm run licenses:check:bundle   # audit what actually ships inside the app bundle
```

The bundle audit is the authoritative one: it builds the Metro bundle and lists every package
that ends up in the app, so "it is only a dev dependency" is a fact and not a hope.

---

## Direct dependencies

| Package                                     | Version | License    | Why we use it                                                                      |
| ------------------------------------------- | ------- | ---------- | ---------------------------------------------------------------------------------- |
| `expo`                                      | 58.1.4  | MIT        | SDK 58 framework, native modules and build tooling                                 |
| `expo-router`                               | 58.1.1  | MIT        | File based routing in `app/`                                                       |
| `expo-constants`                            | 58.0.16 | MIT        | Reads the app config (used by `lib/env.ts`)                                        |
| `expo-linking`                              | 58.0.17 | MIT        | Deep links (`mawjaflow://` scheme), required by expo-router                        |
| `expo-dev-client`                           | 58.0.23 | MIT        | Development build: launcher, dev menu, reload after an OTA update                  |
| `expo-localization`                         | 58.0.5  | MIT        | Device language detection for i18n                                                 |
| `expo-crypto`                               | 58.0.9  | MIT        | `randomUUID()` for an import job, `getRandomBytes()` for the short id of a sticker |
| `expo-notifications`                        | 58.1.12 | MIT        | Push notifications: the token of the phone and the display of the alerts           |
| `expo-device`                               | 58.0.5  | MIT        | Tells a simulator from a real phone: a simulator has no push token                 |
| `expo-splash-screen`                        | 58.0.15 | MIT        | Native splash screen configuration                                                 |
| `expo-status-bar`                           | 58.0.6  | MIT        | Status bar styling                                                                 |
| `expo-system-ui`                            | 58.0.7  | MIT        | Background color of the root, and the splash screen of the system                  |
| `expo-updates`                              | 58.0.24 | MIT        | Reload after switching to an RTL language                                          |
| `@expo/log-box`                             | 58.0.16 | MIT        | Error overlay, required by expo-router                                             |
| `@expo/metro-runtime`                       | 58.0.19 | MIT        | Web fast refresh, required by expo-router                                          |
| `react`                                     | 19.3.0  | MIT        | React runtime                                                                      |
| `react-dom`                                 | 19.3.0  | MIT        | Web target                                                                         |
| `react-native`                              | 0.88.2  | MIT        | React Native runtime                                                               |
| `react-native-web`                          | 0.21.4  | MIT        | Web target                                                                         |
| `react-native-nfc-manager`                  | 4.3.1   | MIT        | NFC read/write on Android and iOS, with its Expo config plugin                     |
| `react-native-safe-area-context`            | 5.11.1  | MIT        | `SafeAreaView`, required by expo-router                                            |
| `react-native-screens`                      | 4.31.0  | MIT        | Native stack navigation, required by expo-router                                   |
| `react-native-url-polyfill`                 | 4.0.0   | MIT        | `URL` implementation `@supabase/supabase-js` needs on React Native                 |
| `@supabase/supabase-js`                     | 2.120.1 | MIT        | Backend client (Postgres, Auth, Edge Functions)                                    |
| `@react-native-async-storage/async-storage` | 2.2.0   | MIT        | Persists the Supabase session on the device                                        |
| `i18next`                                   | 27.2.16 | MIT        | Translation core (ar / fr / en)                                                    |
| `react-i18next`                             | 18.0.4  | MIT        | React bindings for i18next                                                         |
| `expo-print`                                | 58.0.9  | MIT        | Turns the label sheet and the reports into a PDF, and opens the print window       |
| `expo-sharing`                              | 58.0.24 | MIT        | Shares the PDF and the `.xlsx` with the other applications of the phone            |
| `expo-file-system`                          | 58.0.18 | MIT        | Writes the `.xlsx` of the accountant on the disk                                   |
| `qrcode`                                    | 1.5.4   | MIT        | The matrix of the QR code of a label (the SVG is drawn by the app)                 |
| `typescript`                                | 6.0.3   | Apache-2.0 | Type checking                                                                      |
| `zod`                                       | 4.6.7   | MIT        | Strict validation of the answer of the language model (Edge Function)              |
| `eslint`                                    | 9.39.5  | MIT        | Linting                                                                            |
| `eslint-config-expo`                        | 58.0.4  | MIT        | Expo lint rules                                                                    |
| `eslint-config-prettier`                    | 10.2.0  | MIT        | Turns off formatting rules that Prettier owns                                      |
| `prettier`                                  | 3.10.3  | MIT        | Formatting                                                                         |
| `@types/react`                              | 19.3.4  | MIT        | React type definitions                                                             |
| `@types/node`                               | 26.6.12 | MIT        | Types of the Node test runner (unit tests of the Edge Function)                    |
| `tsx`                                       | 4.23.16 | MIT        | Loads the TypeScript of the unit tests: Node 20 cannot run a `.ts` file by itself  |

**All 40 direct dependencies are MIT, except `typescript` which is Apache-2.0. No direct dependency
is outside the allowlist.**

### Phase log

| Phase   | Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phase 0 | 2026-12-21 | Initial dependency tree: 30 direct dependencies, 59 packages in the shipped bundle, 11 transitive packages approved as build-time only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Phase 1 | 2026-12-21 | **No new npm dependency.** The auth screens and the business provider use `@supabase/supabase-js` and `@react-native-async-storage/async-storage`, which were already direct dependencies. The rest of the phase is SQL (`supabase/migrations/`, `supabase/seed.sql`, `supabase/tests/`) and app code. The bundle grew from 59 to 69 packages because the Supabase client is now actually imported by a screen; all 69 are inside the allowlist.                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Phase 2 | 2026-12-21 | Three new direct dependencies, all **MIT**: `zod` (4.6.7) validates the answer of the language model inside the Edge Function, `@types/node` (26.6.12) types the unit tests, `expo-crypto` (58.0.9) gives the app a `randomUUID()` for the id of an import job. `zod` is a **development** dependency: the Edge Function resolves it from npm at deploy time (`npm:zod@4.6.7` in `deno.json`), it is never bundled into the app. The bundle grew from 69 to 70 packages (`expo-crypto`), all inside the allowlist.                                                                                                                                                                                                                                                                                                                                                                                |
| Phase 4 | 2026-12-21 | Two new direct dependencies, both **MIT**: `expo-notifications` (58.1.12) registers the push token of the phone and displays the alerts, `expo-device` (58.0.5) tells a simulator from a real phone (a simulator has no push token). The push messages themselves are sent by the Edge Function `stock-alerts` through the public push service of Expo: **no push SDK is added to the app**. The bundle grew from 70 to 75 packages (`expo-notifications`, `expo-device`, `expo-application`), all inside the allowlist. The Edge Function uses `@supabase/supabase-js`, which was already a dependency.                                                                                                                                                                                                                                                                                          |
| Phase 3 | 2026-12-21 | **No new npm dependency.** The NFC tagging flow uses `react-native-nfc-manager` (MIT), `expo-crypto` (MIT, `getRandomBytes()` for the short id of a sticker) and `@supabase/supabase-js` (MIT), which were already direct dependencies. The rest of the phase is SQL (`supabase/migrations/202612210007_tag_lock.sql`) and app code. The bundle is unchanged: **70 packages, all inside the allowlist**. The 32 new unit tests run on Node with `node:test`, no test framework was added.                                                                                                                                                                                                                                                                                                                                                                                                         |
| Phase 5 | 2026-12-21 | Four new direct dependencies, all **MIT**: `expo-print` (58.0.9) turns the label sheet and the reports into a PDF and opens the print window of the system, `expo-sharing` (58.0.24) shares the PDF and the `.xlsx` with the other applications of the phone, `expo-file-system` (58.0.18, already in the tree as a dependency of `expo`, now a direct dependency) writes the spreadsheet on the disk, and `qrcode` (1.5.4) computes the matrix of the QR code of a label. **No barcode library and no spreadsheet library are added:** the Code 128 encoder (`features/labels/barcode.ts`) and the ZIP writer of the `.xlsx` (`features/exports/zip.ts`) are written by the app, so `pako` (licence "MIT AND Zlib", outside the allowlist) never enters the tree — it came in with `jszip`, which was dropped for that reason. The bundle grew from 75 to 80 packages, all inside the allowlist. |
| Phase 6 | 2026-12-21 | **No new npm dependency.** The analytics screens are pure functions over the rows of the movements, and the "AI product ideas" Edge Function uses `@supabase/supabase-js` (MIT) and `zod` (MIT), which were already dependencies: `zod` stays a **development** dependency, the function resolves it from npm at deploy time (`npm:zod@4.6.7` in `deno.json`), it is never bundled into the app. The language model itself is called over HTTPS from the Edge Function with the secrets of the function: **no SDK of any provider is added to the tree**, and the app never sees the key. The bundle is unchanged: **80 packages, all inside the allowlist**. The new unit tests run on Node with `node:test`, no test framework was added.                                                                                                                                                       |
| Phase 7 | 2026-12-21 | **One new development dependency, MIT**: `tsx` (4.23.16) loads the TypeScript of the unit tests, because Node 20 cannot run a `.ts` file by itself. The phase itself adds the tests of the critical logic (the overwrite warning, the stock maths, the expiry, the policies of the database), the review of the screens, the EAS configuration, the deployment guide and the outline of the privacy policy. The EAS CLI is **not** a dependency either — it is run with `npx eas-cli@latest`, so the tree of the app stays the same. `tsx` is never bundled: the bundle is unchanged at **80 packages, all inside the allowlist**. The unit tests run on Node with `node:test` and `tsx` (the runner is `scripts/run-tests.mjs`), no test framework was added. Its own tree (`esbuild`, `get-tsconfig`, `resolve-pkg-maps` and the `@esbuild/*` binaries) is MIT as well.                         |

No code was copied from a reference project in Phase 1, Phase 2, Phase 3, Phase 4, Phase 5, Phase 6
and Phase 7. The SQL schema follows
the **data model** of InvenTree (MIT) — tables and relations, not code — and keeps its MIT notice in
the reference table below. The parsers of the platforms were written from the public formats of
Shopify, WooCommerce and schema.org. The NFC flow follows the **read/write pattern** of React Native
NFC ReWriter (MIT), not its code.

---

## What ships inside the app

Verified on 2026-12-21 with `npm run licenses:check:bundle`:

**80 packages are bundled into the app, all of them MIT, ISC, Apache-2.0 or 0BSD. Nothing outside the
allowlist ships.**

The 10 packages added in Phase 1 come from the Supabase client that the auth screens now import:
`@supabase/supabase-js` and its `@supabase/auth-js`, `@supabase/postgrest-js`, `@supabase/realtime-js`,
`@supabase/storage-js`, `@supabase/functions-js` and `@supabase/phoenix` sub-packages, plus
`@react-native-async-storage/async-storage` (the session store) and their small dependencies
(`@ungap/structured-clone`, `base64-js`, `whatwg-fetch`). All of them are MIT or ISC.

The package added in Phase 2 is `expo-crypto` (MIT), used for the id of an import job.

Phase 3 added no package: the tagging flow uses `react-native-nfc-manager` (MIT, already there),
`expo-crypto` (MIT, the random bytes of the short id) and the Supabase client (MIT).

The packages added in Phase 4 are `expo-notifications` (MIT, the push token of the phone and the
display of the alerts), `expo-device` (MIT, a simulator has no push token) and `expo-application`
(MIT, pulled in by `expo-notifications`). The messages are sent by the Edge Function through the
public push service of Expo: **no push SDK ships inside the app**.

The packages added in Phase 5 are `expo-print` (MIT, the PDF of the labels and of the reports),
`expo-sharing` (MIT, the share sheet), `expo-file-system` (MIT, the `.xlsx` on the disk) and
`qrcode` (MIT, the matrix of the QR code). **No barcode library and no spreadsheet library ship
inside the app**: the Code 128 encoder and the ZIP writer of the `.xlsx` are written by the app.

Phase 6 added no package: the analytics are pure functions, and the "AI product ideas" Edge Function
calls the language model over HTTPS. **No SDK of any provider ships inside the app**: the provider,
the base URL, the model and the key live in the secrets of the function.

Phase 7 added no package to the app: the phase adds tests, the review of the screens, the EAS
configuration and the documentation. The EAS CLI is run with `npx`, so it never enters the tree, and
`tsx` — the loader of the TypeScript of the unit tests — is a **development** dependency: it runs on the
machine of the developer, never on the phone.

The bundle audit is what proves this. `node_modules` also contains a few packages that are **not**
in the bundle (see below): they belong to the Expo CLI toolchain that runs on a developer machine
or in CI, never on the user's phone.

---

## Transitive packages outside the allowlist

These are pulled in by the Expo CLI toolchain, the config plugins and the linters. **None of them is
bundled into the app** — they run in Node, on a developer machine or in CI. None of them is a GPL or
AGPL package. They are listed here for transparency and need a decision from the project owner.

"Ships in the app" is not an estimate: `npm run licenses:check:bundle` builds the Metro bundle and
checks the licence of every package inside it. The 80 packages it found are all MIT, ISC, Apache-2.0
or 0BSD.

| Package                           | Version      | License       | Pulled in by                                                                                                                             | Ships in the app | Why there is no MIT/Apache/BSD alternative                                                                                                                                                                                                                                                    |
| --------------------------------- | ------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lightningcss`                    | 1.33.0       | MPL-2.0       | `expo` → `@expo/metro-config@58.0.28` (requires `^1.30.1`)                                                                               | no               | The whole `lightningcss` 1.x line is MPL-2.0. It is the Rust CSS transformer Expo's Metro config uses (CSS Modules, Tailwind v4). The MIT alternative in that space is `postcss`, but swapping it means forking `@expo/metro-config`, i.e. maintaining a patched Expo CLI.                    |
| `lightningcss-win32-x64-msvc`     | 1.33.0       | MPL-2.0       | same, prebuilt Windows binary                                                                                                            | no               | Same package, same licence, platform specific build of the crate above.                                                                                                                                                                                                                       |
| `caniuse-lite`                    | 1.0.30001835 | CC-BY-4.0     | `expo` → `@expo/metro-config` → `browserslist@4.30.0` (requires `^1.0.30001835`)                                                         | no               | Not code but data: the Can I Use browser dataset is CC-BY-4.0. `browserslist` cannot compute browser targets without it and hard-depends on it, so the only alternative is forking `browserslist`. The attribution obligation is limited to a build-time data file that never reaches a user. |
| `minimatch`                       | 11.0.20      | BlueOak-1.0.0 | `eslint-config-expo` → `@typescript-eslint/parser` → `@typescript-eslint/typescript-estree@8.76.0` (requires `^11.0.1`)                  | no               | The maintainer re-licensed `minimatch` from ISC to BlueOak-1.0.0 at v10. The dependent pins `^11.0.1`, so the ISC releases (3.x, 5.x, 9.x) do not satisfy it. Forcing an older major below the semver range breaks the `Minimatch` class API those consumers use.                             |
| `minimatch`                       | 10.2.6       | BlueOak-1.0.0 | `expo` → `@expo/fingerprint@0.22.0` (requires `^10.2.6`)                                                                                 | no               | Same re-licensing at v10; the dependent pins `^10.2.6`, so only BlueOak releases satisfy it.                                                                                                                                                                                                  |
| `@isaacs/nonrecursive-glob-match` | 1.1.9        | BlueOak-1.0.0 | `minimatch@10/11` (hard dependency of the new glob internals)                                                                            | no               | Not independently selectable: it ships as part of the `minimatch` v10+ internals and carries the same licence.                                                                                                                                                                                |
| `graceful-fs`                     | 4.2.12       | BlueOak-1.0.0 | `expo` → `@expo/cli` → `@expo/metro-file-map` → `jest-worker` → `jest-util@29.7.0` (requires `^4.2.9`)                                   | no               | v4 is BlueOak-1.0.0; the ISC line (3.x) is out of the pinned range and is deprecated with known file descriptor issues.                                                                                                                                                                       |
| `sax`                             | 2.0.0        | BlueOak-1.0.0 | `expo-splash-screen` → `xml2js@0.6.0` (requires `>=0.6.0`)                                                                               | no               | v2 (2024) moved to BlueOak-1.0.0. This is the **one** case where an allowlisted version exists and is reachable: `sax@1.4.1` is ISC and satisfies `>=0.6.0`, so it could be pinned with an npm `overrides` entry. Not worth the fragility for one build-time package.                         |
| `argparse`                        | 2.0.1        | Python-2.0    | `eslint` → `@eslint/eslintrc` → `js-yaml@4.3.3` (requires `^2.0.1`)                                                                      | no               | `argparse` 2.x is published under the Python licence. MIT-licensed `argparse@1.0.10` exists, but `js-yaml@4` pins `^2.0.1`, and `js-yaml@4` is what ESLint 9 requires.                                                                                                                        |
| `big-integer`                     | 1.6.52       | Unlicense     | `expo` → `@expo/cli` → `bplist-parser@0.3.2` and `expo-splash-screen` → `@expo/config-plugins` → `xcode` → `simple-plist` (pins `1.6.x`) | no               | Every release of the `1.6.x` line is Unlicense (public domain equivalent). There is no MIT-licensed release of this version line.                                                                                                                                                             |
| `stream-buffers`                  | 2.2.0        | Unlicense     | `expo` → `@expo/cli` → `bplist-creator@0.1.0` (pins `2.2.x`)                                                                             | no               | The whole `2.2.x` line is Unlicense; no MIT-licensed release exists for it.                                                                                                                                                                                                                   |

### How each exception is proven

```bash
npm ls <pkg> --all              # the exact chain that pulls the package in
npm ls --omit=dev --all         # packages that exist only through devDependencies disappear
npm run licenses:check:bundle   # builds the bundle and lists every package inside it
```

| Package                           | Chain (`npm ls <pkg> --all`)                                                                                     | In `npm ls --omit=dev` tree? | In the shipped bundle? |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------- | ---------------------- |
| `lightningcss`                    | `expo` → `@expo/metro-config`                                                                                    | yes                          | no                     |
| `lightningcss-win32-x64-msvc`     | same, prebuilt Windows binary                                                                                    | yes                          | no                     |
| `caniuse-lite`                    | `expo` → `@expo/metro-config` → `browserslist`                                                                   | yes                          | no                     |
| `minimatch@10.2.6`                | `expo` → `@expo/fingerprint`                                                                                     | yes                          | no                     |
| `minimatch@11.0.20`               | `eslint-config-expo` → `@typescript-eslint/typescript-estree`                                                    | **no** (dev-only)            | no                     |
| `@isaacs/nonrecursive-glob-match` | `minimatch@10/11`                                                                                                | **no** (dev-only)            | no                     |
| `graceful-fs`                     | `expo` → `@expo/cli` → `@expo/metro-file-map` → `jest-worker` → `jest-util`                                      | yes                          | no                     |
| `sax`                             | `expo-splash-screen` → `xml2js`                                                                                  | yes                          | no                     |
| `argparse`                        | `expo` → `@expo/cli` → `@expo/xcpretty` → `js-yaml`                                                              | yes                          | no                     |
| `big-integer`                     | `expo` → `@expo/cli` → `bplist-parser`; `expo-splash-screen` → `@expo/config-plugins` → `xcode` → `simple-plist` | yes                          | no                     |
| `stream-buffers`                  | `expo` → `@expo/cli` → `bplist-creator`                                                                          | yes                          | no                     |

`npm ls --omit=dev` is **not** sufficient on its own: eight of these stay in the production tree
because they hang off `expo` and `expo-splash-screen`, which are runtime dependencies. npm's
production tree includes the Node side of the Expo CLI (CSS transformer, binary plist parsing,
native project editing) that runs on a developer machine or in CI and is never bundled by Metro.
The bundle audit is the proof that none of them reaches a user.

### Copyleft check

No package in the tree is licensed GPL, AGPL, LGPL, SSPL or EUPL. The only licence string in the
whole tree that contains the word "GPL" is `node-forge@1.4.5`, published as
`(BSD-3-Clause OR GPL-2.0)`: it is dual licensed, we use the **BSD-3-Clause** branch, and it is not
in the shipped bundle (it comes from `expo-updates` → `@expo/code-signing-certificates` and
`@expo/cli`).

Notes:

- **MPL-2.0** is weak copyleft: the obligation only triggers when a file of the package is
  modified. We do not modify it.
- **BlueOak-1.0.0**, **Python-2.0** and **Unlicense** are permissive, they are simply not on the
  allowlist.
- **CC-BY-4.0** is a content licence; it covers the `caniuse-lite` browser data, not shipped code.
- Removing them means forking the Expo CLI, so the realistic options are "approve as build-time
  only" or "stop using the Expo CLI".

**Status: approved by the project owner on 2026-12-21 as "build-time only".**

The approval is enforced in `scripts/check-licenses.mjs`:

- The dependency tree audit accepts exactly these packages as approved exceptions and exits 0.
- The **bundle audit accepts none**. If any of these packages ever shows up in the app bundle, the
  bundle audit fails. That is the safety net of this approval: a future change that pulls the Expo
  CLI into the app turns the check red instead of shipping silently.

## Approval log

| Date       | Decision                                                                                                                                   | By            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| 2026-12-21 | The 11 transitive packages listed above are approved as **build-time only**. They belong to the Expo CLI toolchain and never reach a user. | Project owner |

## Vendored code

| Package            | Licence | Where it comes from                                                                                                                                                                              |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `compare-versions` | MIT     | Not installed as its own package: it is vendored inside the prebuilt bundle of `react-devtools-core` (MIT), which React Native dev support pulls in. Documented in `scripts/check-licenses.mjs`. |

---

## Reference projects (not dependencies)

These are design references only. No code is bundled and nothing is installed.

| Project                                                                      | Licence | How we use it                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [InvenTree](https://github.com/InvenTree/InvenTree)                          | MIT     | Data model reference for stock locations, batches and stock movements. No Python code is ported. If a snippet is ever copied, the MIT notice is kept and reported to the project owner.                                                                                                     |
| [React Native NFC ReWriter](https://github.com/wiktornowicki/NfcReactNative) | MIT     | Reference for NFC read and write patterns only. No code is copied; its licence has to be verified and approved before any snippet is reused.                                                                                                                                                |
| [Open Food Facts](https://world.openfoodfacts.org/)                          | ODbL    | Optional on-demand lookup by barcode, through the public API. No npm dependency, no code shipped.                                                                                                                                                                                           |
| ISO/IEC 15417 (Code 128)                                                     | —       | The **symbol table** of the Code 128 barcode: the widths of the bars and the spaces of every symbol. It is the factual data of a standard, not code, and it was checked against the worked example of the standard. The encoder of the app (`features/labels/barcode.ts`) is written by us. |

### Open Food Facts obligations

- On-demand lookup by barcode only. **Never bulk import it into our database.**
- **Never store its data as our own catalog.** It is shown as third party data, linked back to the
  source.
- Wherever its data appears, the UI shows
  `Data from Open Food Facts contributors (ODbL)` with a link to <https://world.openfoodfacts.org/>.
- The ODbL licence is outside the allowlist: using the API requires the project owner's approval
  before the feature is built.
