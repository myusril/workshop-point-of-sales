# Mobile app — Workshop POS

Android operations app for Workshop POS. Cashier till, payment and receipt flows,
Bluetooth ESC/POS printing, server A4 PDF fallback, and a read-only mechanic
surface. The app is online-first; there is no offline queue, void, or edit.

## Stack

- Expo SDK 58, Expo Router, React Native 0.88, TypeScript strict.
- gluestack-ui v5 copy-paste components in `src/components/ui`.
- TanStack Query for server state; `@workshop/contracts` for DTOs and
  `@workshop/domain` for exact money, quantity, and tax math.
- NativeWind v5 RC with Tailwind CSS 4 (required by gluestack-ui v5). Root
  `package.json` pins `@expo/metro-config` → `lightningcss` 1.30.1; 1.33.0 cannot
  parse NativeWind 5 CSS. Web keeps 1.33.0. Do not remove the override without
  re-running `npm run mobile:export` and the web build.
- `expo-secure-store` for the bearer token, selected outlet, and printer;
  `expo-file-system` + `expo-sharing` for the server PDF; `expo-crypto` for
  idempotency UUIDs.
- A local Expo module at `modules/bluetooth-escpos` (in-repo Kotlin RFCOMM) and
  an in-repo TypeScript ESC/POS builder. No third-party printer library ships.
  See [ADR-0003](../../docs/adr/0003-bluetooth-classic-transport.md).
- Jest + React Native Testing Library; native Bluetooth, file-system, sharing,
  and crypto modules are mocked. No device is required for unit tests.

## Configuration

Create `apps/mobile/.env` (gitignored):

```text
EXPO_PUBLIC_API_URL=https://pos.example.com
```

Without it the app falls back to `http://10.0.2.2:3000` for the Android emulator.
Never put a secret in an `EXPO_PUBLIC_*` value. For a physical device on the LAN,
add the same origin to the server's `BETTER_AUTH_TRUSTED_ORIGINS`.

The app logs no request/response bodies, bearer tokens, Bluetooth MACs, printer
payloads, customer phone/email/address, or error text containing PII.

## Session, outlet, and capability

- `POST /api/auth/sign-in/email` returns the bearer token in `set-auth-token`.
- `GET /api/v1/me` supplies the user and active outlets. A `401` clears the
  token, the stored outlet id, and the query cache exactly once; there is no
  retry loop.
- One outlet auto-selects; multiple outlets show a picker. The selected outlet
  is stored under `workshop.outlet.v1` and validated against `/me` on hydrate.
- The server does not project the outlet role. Capability is a client gate, not
  authorization:
  - `isOwner` → till.
  - A `GET /transactions?limit=1` probe returning `200` → till.
  - `403 TRANSACTION_READ_FORBIDDEN` → mechanic.
  - `404` → outlet unavailable; clear the selection.
  - Anything else → error with retry; never a guessed role.
- Owner/Admin get the same till surface as Cashier; Admin-only API powers remain
  unused on mobile. Mechanic screens never request or render money, payments,
  balance, tax, discounts, customer contact, other mechanics, or print actions.

## Screen map

| Route | Purpose |
|---|---|
| `/login` | Email/password sign-in |
| `/home` | Outlet/capability gate and redirect |
| `/till` | Cashier home, printer status, last five transactions |
| `/till/history` | Search, payment filter, cursor pagination |
| `/till/settings` | Outlet tax, paired printer, 58/80 width, test print, sign out |
| `/till/transactions/new` | Customer → vehicle → composer; final on save |
| `/till/transactions/:id` | Items, payments, balance, receipt actions |
| `/till/transactions/:id/pay` | Cash/transfer/QRIS/debit/credit payment |
| `/till/transactions/:id/receipt` | Bluetooth print, preview, PDF/share states |
| `/mechanic` | Tugas Saya: self labour rows, last 30 days |
| `/mechanic/vehicles` | Outlet vehicle search |
| `/mechanic/vehicles/:id` | Mechanic-filtered service history |
| `/mechanic/transactions/:id` | Labour-only transaction detail |

Till and mechanic routes are separate path segments and each layout redirects to
`/home` when the capability does not match. No data query runs before the guard
resolves.

## Transactions and payments

- Labour, parts, or mixed lines; optional mechanic per labour line; optional
  odometer and internal notes (never printed). No discount, price override,
  stock override, void, edit, or delete on mobile.
- Totals preview uses `calculateTransactionTotals` from `@workshop/domain`, with
  the outlet's tax rate and inclusive flag.
- Create sends the frozen request and one `Idempotency-Key` per draft revision.
  Any edit creates a new key; a network retry without an edit reuses it. A
  double tap cannot submit twice.
- Part lines send `partId` and `quantity` only; the server owns the catalogue
  price and stock validation. `409 STOCK_INSUFFICIENT` and `422
  VALIDATION_FAILED` keep the draft and show inline errors.
- Cash requires `tenderedAmount ≥ amount`; non-cash rejects tendered input.
  Overpayment is blocked client-side and by `422 PAYMENT_EXCEEDS_BALANCE`.
- Payments are independent of finality; partial payments are valid and a later
  payment can be added without editing items.

## Bluetooth ESC/POS printing

- The transport is Bluetooth Classic SPP to a **paired** printer. Discovery is
  paired-device-only; there is no scan/pair UI. Pair the printer in Android
  Settings first.
- The local config plugin `plugins/with-bluetooth-permissions.js` declares
  `BLUETOOTH`/`BLUETOOTH_ADMIN` capped at API 30, `BLUETOOTH_CONNECT`, and
  `BLUETOOTH_SCAN` with `neverForLocation`; it removes `BLUETOOTH_ADVERTISE`,
  `ACCESS_FINE_LOCATION`, and `ACCESS_COARSE_LOCATION`. Android 12+ requests
  CONNECT then SCAN at runtime; denial shows a PDF fallback and never calls the
  native module.
- The selected printer (`workshop.printer.v1`) stores MAC, name, and width
  58/80. MACs are validated; corrupt settings are cleared. Widths are 32 and 48
  Font-A columns.
- The receipt is minimal: outlet header, invoice, WIB date, customer name,
  vehicle, odometer, items with quantities/prices/mechanic, totals, payments,
  balance, footer. Customer phone/email/address, notes, unit cost, transaction
  id, outlet code, QR/barcode, URLs, void reason, and refund references are
  excluded. Text is sanitized and wrapped; ESC/POS bytes end with a 20 mm feed
  and a partial cut.
- The module has no paper-sensor API. Out-of-paper is indistinguishable from a
  write or connection failure; the app shows the generic failure and offers PDF.
- Native print is wrapped in a 20-second timeout. Late resolutions are ignored.
  Failures never crash the app and never roll back the saved transaction.

## PDF fallback

`GET /api/v1/outlets/:id/transactions/:tid/receipt.pdf` is downloaded with the
bearer header into `Paths.cache` via `expo-file-system` and shared with
`expo-sharing` as `application/pdf`. The token is never placed in the URL or a
filename. `401` clears the session; `404` reports a missing receipt. The cache is
deleted before re-download and on sign-out. `expo-print` and local HTML/PDF
renderers are intentionally absent.

## Commands

Run from the repository root:

```sh
npm run typecheck --workspace @workshop/mobile
npm run lint --workspace @workshop/mobile
npm run format:check
npm run test:mobile
npm run mobile:export
npm run mobile:prebuild
# After prebuild, with the Android SDK:
(cd apps/mobile/android && ./gradlew :app:assembleDebug)
npm run mobile:android   # only with a connected device/emulator
```

`mobile:prebuild` generates `apps/mobile/android` (gitignored). The development
build is produced locally with Gradle; Expo Go and EAS are not runtime or
handover dependencies. CI verifies typecheck/lint/Jest/export/build only. Printing
on a physical printer requires the reference-device checklist in
`docs/STATUS.md` / the WP6 brief; a successful Gradle build is not a print claim.

## Known risks and boundaries

- NativeWind 5.0.0-rc.2 is pinned because gluestack-ui v5 requires it.
- Android-only. No iOS, push, analytics, telemetry, error tracker, camera,
  barcode, offline queue, draft persistence, background sync, Expo Go, or EAS.
- Bluetooth Classic SPP is paired-device-only and Android 10+; older devices are
  not tested.
- The in-repo Kotlin transport was adopted after `react-native-thermal-printer`
  and `react-native-bluetooth-classic` both failed the G0 Gradle spike. Do not
  patch `node_modules`, disable the New Architecture, or replace the transport
  without an ADR.
