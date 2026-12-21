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

| Package                                     | Version | License    | Why we use it                                                      |
| ------------------------------------------- | ------- | ---------- | ------------------------------------------------------------------ |
| `expo`                                      | 58.1.4  | MIT        | SDK 58 framework, native modules and build tooling                 |
| `expo-router`                               | 58.1.1  | MIT        | File based routing in `app/`                                       |
| `expo-constants`                            | 58.0.16 | MIT        | Reads the app config (used by `lib/env.ts`)                        |
| `expo-linking`                              | 58.0.17 | MIT        | Deep links (`mawjaflow://` scheme), required by expo-router        |
| `expo-localization`                         | 58.0.5  | MIT        | Device language detection for i18n                                 |
| `expo-splash-screen`                        | 58.0.15 | MIT        | Native splash screen configuration                                 |
| `expo-status-bar`                           | 58.0.6  | MIT        | Status bar styling                                                 |
| `expo-updates`                              | 58.0.24 | MIT        | Reload after switching to an RTL language                          |
| `@expo/log-box`                             | 58.0.16 | MIT        | Error overlay, required by expo-router                             |
| `@expo/metro-runtime`                       | 58.0.19 | MIT        | Web fast refresh, required by expo-router                          |
| `react`                                     | 19.3.0  | MIT        | React runtime                                                      |
| `react-dom`                                 | 19.3.0  | MIT        | Web target                                                         |
| `react-native`                              | 0.88.2  | MIT        | React Native runtime                                               |
| `react-native-web`                          | 0.21.4  | MIT        | Web target                                                         |
| `react-native-nfc-manager`                  | 4.3.1   | MIT        | NFC read/write on Android and iOS, with its Expo config plugin     |
| `react-native-safe-area-context`            | 5.11.1  | MIT        | `SafeAreaView`, required by expo-router                            |
| `react-native-screens`                      | 4.31.0  | MIT        | Native stack navigation, required by expo-router                   |
| `react-native-url-polyfill`                 | 4.0.0   | MIT        | `URL` implementation `@supabase/supabase-js` needs on React Native |
| `@supabase/supabase-js`                     | 2.120.1 | MIT        | Backend client (Postgres, Auth, Edge Functions)                    |
| `@react-native-async-storage/async-storage` | 2.2.0   | MIT        | Persists the Supabase session on the device                        |
| `i18next`                                   | 27.2.16 | MIT        | Translation core (ar / fr / en)                                    |
| `react-i18next`                             | 18.0.4  | MIT        | React bindings for i18next                                         |
| `typescript`                                | 6.0.3   | Apache-2.0 | Type checking                                                      |
| `eslint`                                    | 9.39.5  | MIT        | Linting                                                            |
| `eslint-config-expo`                        | 58.0.4  | MIT        | Expo lint rules                                                    |
| `eslint-config-prettier`                    | 10.2.0  | MIT        | Turns off formatting rules that Prettier owns                      |
| `prettier`                                  | 3.10.3  | MIT        | Formatting                                                         |
| `@types/react`                              | 19.3.4  | MIT        | React type definitions                                             |

**All 29 direct dependencies are MIT, except `typescript` which is Apache-2.0. No direct dependency
is outside the allowlist.**

---

## What ships inside the app

Verified on 2026-12-21 with `npm run licenses:check:bundle`:

**57 packages are bundled into the app, all of them MIT, ISC or Apache-2.0. Nothing outside the
allowlist ships.**

The bundle audit is what proves this. `node_modules` also contains a few packages that are **not**
in the bundle (see below): they belong to the Expo CLI toolchain that runs on a developer machine
or in CI, never on the user's phone.

---

## Transitive packages outside the allowlist

These are pulled in by the Expo CLI toolchain. None of them is bundled into the app, and none of
them is a GPL or AGPL package. They are listed here for transparency and need a decision from the
project owner.

| Package                                                                   | Version                                   | License       | Where it comes from                                | Ships in the app |
| ------------------------------------------------------------------------- | ----------------------------------------- | ------------- | -------------------------------------------------- | ---------------- |
| `lightningcss` (+ `lightningcss-win32-x64-msvc`)                          | 1.33.0                                    | MPL-2.0       | CSS transformer of `@expo/metro-config` (Expo CLI) | no               |
| `caniuse-lite`                                                            | 1.0.30001835                              | CC-BY-4.0     | Browser support data for `browserslist` (Expo CLI) | no               |
| `minimatch` (x2), `@isaacs/nonrecursive-glob-match`, `graceful-fs`, `sax` | 10.2.6 / 11.0.20 / 1.1.9 / 4.2.12 / 2.0.0 | BlueOak-1.0.0 | Glob and file system helpers of the CLI toolchain  | no               |
| `argparse`                                                                | 2.0.1                                     | Python-2.0    | CLI argument parsing (dev toolchain)               | no               |
| `big-integer`, `stream-buffers`                                           | 1.6.52 / 2.2.0                            | Unlicense     | Binary plist handling in the Expo CLI              | no               |

Notes:

- **MPL-2.0** is weak copyleft: the obligation only triggers when a file of the package is
  modified. We do not modify it.
- **BlueOak-1.0.0**, **Python-2.0** and **Unlicense** are permissive, they are simply not on the
  allowlist.
- **CC-BY-4.0** is a content licence; it covers the `caniuse-lite` browser data, not shipped code.
- They cannot be removed without forking the Expo CLI, so the realistic options are "approve as
  build-time only" or "stop using the Expo CLI".

**Status: pending approval by the project owner.**

## Vendored code

| Package            | Licence | Where it comes from                                                                                                                                                                              |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `compare-versions` | MIT     | Not installed as its own package: it is vendored inside the prebuilt bundle of `react-devtools-core` (MIT), which React Native dev support pulls in. Documented in `scripts/check-licenses.mjs`. |

---

## Reference projects (not dependencies)

These are design references only. No code is bundled and nothing is installed.

| Project                                                                      | Licence | How we use it                                                                                                                                                                           |
| ---------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [InvenTree](https://github.com/InvenTree/InvenTree)                          | MIT     | Data model reference for stock locations, batches and stock movements. No Python code is ported. If a snippet is ever copied, the MIT notice is kept and reported to the project owner. |
| [React Native NFC ReWriter](https://github.com/wiktornowicki/NfcReactNative) | MIT     | Reference for NFC read and write patterns only. No code is copied; its licence has to be verified and approved before any snippet is reused.                                            |
| [Open Food Facts](https://world.openfoodfacts.org/)                          | ODbL    | Optional on-demand lookup by barcode, through the public API. No npm dependency, no code shipped.                                                                                       |

### Open Food Facts obligations

- On-demand lookup by barcode only. **Never bulk import it into our database.**
- **Never store its data as our own catalog.** It is shown as third party data, linked back to the
  source.
- Wherever its data appears, the UI shows
  `Data from Open Food Facts contributors (ODbL)` with a link to <https://world.openfoodfacts.org/>.
- The ODbL licence is outside the allowlist: using the API requires the project owner's approval
  before the feature is built.
