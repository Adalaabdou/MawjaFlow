# Deployment guide

How to put MawjaFlow in the hands of a shop: the order of the operations, the commands, and what
has to be checked before a release. It is a short guide: the details of the code are in the
[README](../README.md).

> **Nothing in this guide has been run from this repository.** The migrations, the Edge Functions and
> the builds change real services. Every command below is a command the **owner** runs, after reading
> it.

## 1. What has to exist before the first build

| What                       | Why                                                             | Where it lives                            |
| -------------------------- | --------------------------------------------------------------- | ----------------------------------------- |
| A Supabase project         | the database, the authentication, the Edge Functions            | supabase.com                              |
| An Expo account            | the builds (the `projectId` of `app.json` already points at it) | expo.dev, signed in with `abdouadala`     |
| An Apple Developer account | the iOS build, the NFC capability                               | developer.apple.com, a **paid** account   |
| A Google Play account      | the Android release                                             | play.google.com                           |
| The keys of the LLM        | the "AI product ideas" function                                 | the secrets of the function (server side) |

The three environment variables of the app are public by construction (they are in the bundle of the
app): the URL of the project and the **anon** key. The service role key never enters the app.

```bash
# the local file, never committed (it is in .gitignore)
EXPO_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
EXPO_PUBLIC_APP_URL=https://mawjaflow.app
```

On EAS, the same variables are **environment variables** (not secrets: they are public in the app):

```bash
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR-PROJECT-REF.supabase.co"
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "your-anon-key"
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_APP_URL --value "https://mawjaflow.app"
```

The key of the language model is the opposite: it stays on the server, in the secrets of the function.

```bash
supabase secrets set LLM_PROVIDER=openai-compatible
supabase secrets set LLM_BASE_URL=https://api.minimax.io/v1
supabase secrets set LLM_MODEL=MiniMax-M3.1-Flash
supabase secrets set LLM_API_KEY=your-key
```

## 2. The order of a release

The order is not a preference: a screen that reads a table that does not exist yet breaks.

1. **the database** — `supabase db push` applies the migrations that were reviewed;
2. **the functions** — `supabase functions deploy <name>`;
3. **the app** — the build, then the update or the store submission.

> `main` must only receive migrations that have been reviewed: the Supabase GitHub integration
> applies the migrations that reach `main` to the production database, by itself.

## 3. The database

```bash
supabase link --project-ref YOUR-PROJECT-REF     # once per machine
supabase db push                                # applies the migrations of supabase/migrations, in order
supabase db reset                               # a local database, with supabase/seed.sql
supabase test db                                # the Row Level Security tests (pgTAP)
```

The migrations of `supabase/migrations/` are numbered and each one can be read on its own. Read the
one you are about to apply, then apply it.

## 4. The Edge Functions

```bash
supabase functions deploy import-domain
supabase functions deploy stock-alerts
supabase functions deploy product-ideas
```

`stock-alerts` runs once a day: its schedule is a cron job of the project (`0 7 * * *`, UTC). It is
created by the migration when the two secrets of the vault are there, and it can be created by hand
in Supabase → Edge Functions → Schedules.

## 5. The builds

The EAS CLI is not a dependency of the project (it would only add weight to the tree): it is run
with `npx`.

```bash
npx eas-cli@latest login                 # once per machine
npx eas-cli@latest build --platform android --profile preview   # an APK, for the team
npx eas-cli@latest build --platform ios --profile preview       # an IPA, for the team
npx eas-cli@latest build --platform all --profile production    # the release
```

| Profile       | What it is                                                                 | Where it goes            |
| ------------- | -------------------------------------------------------------------------- | ------------------------ |
| `development` | a development build (the app runs with `npm start`)                        | the phone of a developer |
| `preview`     | a release build, internal, an APK on Android                               | the team, by link        |
| `production`  | a release build, signed for the stores, the build number goes up by itself | the stores               |

The build number (`versionCode` on Android, `buildNumber` on iOS) is held by Expo
(`appVersionSource: "remote"` in `eas.json`): it goes up by itself on every production build, so
the same build is never uploaded twice to a store.

### iOS and the NFC

The app reads and writes NFC stickers. The Apple Developer account must have the **Near Field
Communication Tag Reading** capability enabled for the bundle identifier `app.mawjaflow`, otherwise
the build is rejected at install time. The entitlement itself is added by the config plugin
(`react-native-nfc-manager`), the **capability** is a setting of the Apple Developer portal.

### Android

The permission `android.permission.NFC` is declared by the config plugin too. The release build is
an `.aab` (the format the Play Store wants), the preview build is an `.apk` (installable by hand).

### The stores

```bash
npx eas-cli@latest submit --platform ios --profile production     # to TestFlight / App Store Connect
npx eas-cli@latest submit --platform android --profile production # to the Play Store
```

Both need their own credentials (an App Store Connect API key for iOS, a service account JSON for
Google Play). The CLI asks for them the first time and stores them.

## 6. The updates (expo-updates)

The JavaScript of the app can be updated without a new build. A build looks for the updates of its
**channel**:

| Channel      | Who gets them          | How it is published                              |
| ------------ | ---------------------- | ------------------------------------------------ |
| `preview`    | the team               | `npx eas-cli@latest update --channel preview`    |
| `production` | the users of the store | `npx eas-cli@latest update --channel production` |

The channels are created once:

```bash
npx eas-cli@latest channel:create preview
npx eas-cli@latest channel:create production
```

> **The rule of the versions.** The runtime of the updates follows the version of the app
> (`runtimeVersion: { "policy": "appVersion" }`): an update of the JavaScript only reaches the
> phones that run the **same** version of the app. So **a phase that adds a migration has to raise
> `version` in `app.json`**: the new database and the new JavaScript have to arrive together, and an
> update that expects a table that does not exist yet would break the screen that uses it.
>
> A phase that changes nothing but the JavaScript (a new screen, a new translation) can be sent as
> an update, without a new build.

## 7. How to go back

- **The app**: the stores keep the previous version, and it can be released again. The updates are
  reverted with `npx eas-cli@latest update:rollback --channel production` (the previous update of
  the channel comes back).
- **The database**: a migration is **not** undone by a rollback of the app. The migrations are
  written to be additive (a new table, a new column with a default), so an old version of the app
  keeps working with a newer database. When a migration has to be undone, it is a **new** migration
  that undoes the previous one, never an edit of a migration that was already applied.
- **The functions**: `supabase functions deploy <name>` deploys the current code of the folder, so a
  rollback is a checkout of the previous code and a new deploy.

## 8. The checklist of a release

- [ ] the migration has been read, and it is in `main` (reviewed, nothing else)
- [ ] `supabase db push` has been run, and the tables of the new screens exist
- [ ] the functions are deployed, and their secrets are set
- [ ] `npm run typecheck`, `npm run lint`, `npm test` and `npm run licenses:check:bundle` are green
      (Node.js **20.6** or newer: the test runner needs `node --import`)
- [ ] the manual test checklist of the README is done on a real phone (NFC needs a real phone)
- [ ] the version of `app.json` is raised if the phase adds a migration
- [ ] the build is green on both platforms, and the preview build is installed on a real phone
- [ ] the privacy policy of `docs/PRIVACY.md` is complete and published before the first store
      submission
