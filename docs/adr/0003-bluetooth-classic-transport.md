# ADR-0003 — Bluetooth Classic Transport for Android ESC/POS Printing

| Field | Value |
|---|---|
| Status | **Accepted** — Founder decision, 2026-12-07; in-repo Kotlin fallback implemented |
| Supersedes | ADR-0001 §3 printing-library choice; ADR-0002 mobile stack does not change |
| Scope | WP6 Android Bluetooth ESC/POS printing |
| License | No third-party Bluetooth/printer library ships; in-repo module is proprietary/UNLICENSED; the MIT transport candidate was not adopted; no GPL/AGPL/SSPL |

## Context

ADR-0001/ADR-0002 named `react-native-thermal-printer@2.3.6` (MIT) for Android ESC/POS Bluetooth printing. The WP6 G0 build spike proved it cannot evaluate under the current stack:

```text
Could not find method jcenter()
Build file: node_modules/react-native-thermal-printer/android/build.gradle line 52
implementation "com.facebook.react:react-native:+"
```

The package was last published in 2023, has no Expo config plugin, targets AGP 7.3.1/compileSdk 33, and its Android permission methods leave promises pending. Patching `node_modules` ad hoc is prohibited.

The product still requires Android Bluetooth ESC/POS printing. The transport (Bluetooth Classic SPP) and the receipt protocol (ESC/POS bytes) are separable concerns.

## Decision

1. First choice was **`react-native-bluetooth-classic@1.73.0-rc.17`** (MIT, RN ≥ 0.73.1, New Architecture, maintained November 2025; 267★/113 forks/63 versions) as the Bluetooth Classic transport. Its G0 re-spike failed at the AGP 9 `BuildConfig` boundary, so the Founder-approved **fallback is implemented instead**: an in-repo Expo module `apps/mobile/modules/bluetooth-escpos` (Kotlin RFCOMM transport, `UNLICENSED` proprietary app code). No third-party Bluetooth or printer library ships in the app.
2. Implement the **ESC/POS receipt builder and print adapter inside `apps/mobile`** using our own tested byte builder for 58/80 mm receipts. Do not add a second third-party printer library; do not use DantSu directly.
3. Keep the local Expo config plugin for the minimal Android permission surface (`BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN` with `neverForLocation`; legacy `BLUETOOTH`/`BLUETOOTH_ADMIN` capped at API 30; remove `BLUETOOTH_ADVERTISE` and paired-only `ACCESS_FINE_LOCATION`).
4. Keep the existing server A4 receipt PDF as the fallback, downloaded with the bearer token via `expo-file-system` and shared via `expo-sharing`. No `expo-print`/second renderer.
5. The G0 gate remains mandatory: prebuild + `:app:assembleDebug` + runtime smoke (`NativeModules` defined; paired-device call resolves/rejects after the permission gate). If the transport library cannot compile on RN 0.88/Gradle 9, implement the **Founder-approved fallback**: a small in-repo Kotlin RFCOMM + ESC/POS module. Do not patch `node_modules`, disable New Architecture, or claim printing without the device checklist.

## Outcome (2026-12-07)

- `react-native-thermal-printer@2.3.6` failed G0 at removed `jcenter()`/legacy RN coordinate.
- `react-native-bluetooth-classic@1.73.0-rc.17` also failed the re-spike at AGP 9 `BuildConfig`.
- The pre-approved fallback was implemented: `apps/mobile/modules/bluetooth-escpos` Kotlin RFCOMM transport + in-repo ESC/POS builder; prebuild/`:app:assembleDebug` and the emulator runtime smoke were exercised. No third-party Bluetooth/printer library ships.
- Physical 58/80 printing, paper-out/disconnect fallback, and the SC-02 reference-tablet timing remain Founder device-demo gates; CI does not claim them.

## Consequences

- `apps/mobile/package.json` adds no third-party Bluetooth or printer package: the transport is the in-repo `apps/mobile/modules/bluetooth-escpos` Kotlin module (`UNLICENSED` proprietary app code), alongside the frozen TanStack Query / expo-file-system / expo-sharing / expo-crypto / `@workshop/domain` additions.
- The receipt builder is owned and tested in-repo; formatting/wrapping/cut/feed are deterministic and mockable.
- Android Classic SPP is paired-device-only; no printer discovery/location requirement. iTunes/iOS remains out of scope.
- License audit remains permissive: the in-repo module is proprietary/`UNLICENSED` and is not a third-party dependency; the only native third-party build dependency is AndroidX `core-ktx` (Apache-2.0). `react-native-bluetooth-classic@1.73.0-rc.17` (MIT) and `react-native-thermal-printer@2.3.6` (MIT) were evaluated and **not adopted**; neither is in `package.json` or the lockfile.
- ADR-0001/ADR-0002 printing references are superseded by this ADR; all other mobile/stack decisions remain.

## References

- `react-native-bluetooth-classic` npm 1.73.0-rc.17, MIT, modified 2025-11-19; peer `react-native >= 0.73.1`; React Native Directory New Architecture. Evaluated candidate, not adopted and not distributed.
- `react-native-thermal-printer@2.3.6` npm metadata, MIT, modified 2023-05-07; evaluated candidate, rejected at G0 and not distributed.
- PRD US-10/FR-015/SC-02; ADR-0001 §3; ADR-0002 mobile pins.
