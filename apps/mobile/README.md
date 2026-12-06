# Mobile app — Workshop POS

Android operations app shell for Workshop POS. WP1 delivers authentication and
outlet context only; business flows and Bluetooth printing arrive in later work
packages.

## Stack

- Expo SDK 58, Expo Router, React Native, TypeScript strict.
- gluestack-ui v5 copy-paste components in `src/components/ui`.
- NativeWind v5 RC with Tailwind CSS 4 (gluestack-ui v5 requires NativeWind v5;
  NativeWind 4.2.7 is the stable line for Tailwind 3 and is not compatible with
  gluestack-ui v5). This is a deliberate, pinned RC dependency.
- Root `package.json` pins `@expo/metro-config` → `lightningcss` 1.30.1.
  lightningcss 1.33.0 cannot parse NativeWind 5 CSS (`Specifier` deserialize
  error); 1.30.1 is required for the Android bundle. Web keeps 1.33.0. Do not
  remove the override without re-running `npm run mobile:export` and the web
  build.
- `expo-secure-store` for the bearer token, `expo-splash-screen`,
  `expo-status-bar`, `react-native-safe-area-context`.
- Jest + React Native Testing Library, no emulator required for tests.

## Configuration

Create `apps/mobile/.env` (gitignored) and set the API origin:

```text
EXPO_PUBLIC_API_URL=https://pos.example.com
```

`EXPO_PUBLIC_API_URL` is embedded at build time. Without it the app falls back
to `http://10.0.2.2:3000` for local Android emulator development. Never put a
secret in an `EXPO_PUBLIC_*` value.

For a physical device on the LAN, the server must trust the same origin:
set `BETTER_AUTH_TRUSTED_ORIGINS` (comma-separated) to the API origin, e.g.
`http://192.168.1.50:3000`. Production trusts only the public app origin.

The API contract consumed by this shell:

- `POST /api/auth/sign-in/email` → `set-auth-token` response header.
- `GET /api/v1/me` with `Authorization: Bearer <token>`.
- Error envelope: `{ "error": { "code", "message", "details"? } }`.

A `401` from an authenticated request deletes the stored token and returns the
app to the login screen.

## Commands

Run from the repository root:

```sh
npm run typecheck --workspace @workshop/mobile
npm run lint --workspace @workshop/mobile
npm run test:mobile
npm run mobile:export
npm run mobile:prebuild
npm run mobile:android
```

`npm run mobile:prebuild` generates the Android native project. `npm run
mobile:android` builds and installs a local development build on a connected
device; Expo Go and EAS are not part of the runtime or handover workflow.

## Scope guardrails

- No push notifications, analytics, telemetry, error tracker, or external CDN.
- No offline transaction queue.
- No Bluetooth/ESC-POS printing in WP1.
- Only the session token is stored on device; the user profile and outlets are
  held in memory and re-fetched from `/api/v1/me`.
- Synthetic credentials only in tests and fixtures.
