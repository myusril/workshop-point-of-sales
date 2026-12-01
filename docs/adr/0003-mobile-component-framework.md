# ADR-0003 — Mobile component and icon framework

**Status:** Accepted. Spike run 2026-12-01; Option B adopted (copy-owned Reusables patterns + `@rn-primitives/dialog` + the existing token theme).
**Date:** 2026-11-30
**Decision owner:** `cto-architect` review; founder approval is the gate.
**Related:** `docs/ui/cross-platform-redesign.md`, `docs/ui/research/cross-platform-pos-redesign-2026-11-30.md`, `docs/adr/0001-stack-and-architecture.md`.

---

## 1. Context

The mobile app is Expo 58 / React Native 0.88 / React 19.3 with TypeScript strict mode. It currently uses:

- plain React Native `View`, `Text`, `Pressable`, `TextInput`, `ScrollView`;
- a typed theme object generated from `@workshop-pos/design-tokens` (`src/theme/theme.ts`);
- hand-written primitives in `src/components/ui.tsx`, `forms.tsx`, `chrome.tsx`;
- `lucide-react-native` for icons (already installed);
- no component library, no Tailwind/NativeWind, no styling compiler.

The web back-office uses copied shadcn/ui components and CSS custom properties generated from the same tokens. The founder asked for a mobile component/icon approach close to shadcn/ui, with best-practice React Native choices, and one visual language across web and mobile.

The redesign adds product/service cards, a phone cart bar/bottom sheet, a tablet cart panel, a payment method control, a status rail, a tablet two-pane, and more overlay/decision surfaces. The component layer must support these without introducing a second token system or a heavy runtime.

## 2. Decision drivers

1. **One token source.** `docs/ui/tokens.json` → `packages/design-tokens` is the contract for web and mobile. A component system that invents a parallel theme is a regression.
2. **Copy ownership.** shadcn’s value is that component source lives in the repository and can be changed. A closed runtime component library is a poorer fit.
3. **Accessibility primitives.** Dialogs, sheets, menus, switches, and form controls need focus management and roles. Hand-rolling all of them is expensive; a primitive layer is justified.
4. **Expo 58 / RN 0.88 compatibility.** The app is on a recent SDK. A styling system that documents only Expo 57 is a risk, not a default.
5. **Bundle and cold start.** The target is a 2 GB RAM Android 8.0 device with a cold start ≤ 5 s (DESIGN §7.9). A compiler/runtime that adds significant startup cost is unacceptable.
6. **Maintenance.** The buyer must be able to maintain the app after handover. Fewer moving parts, permissive licenses, and local source win.
7. **Web parity.** The mobile app is Android-first; web parity is mainly token/visual parity. A system that requires a web runtime is not necessary.

## 3. Options

### Option A — React Native Reusables + NativeWind (verbatim)

Copy the React Native Reusables component source and style it with NativeWind/Tailwind classes; use `@rn-primitives` for behavior.

- **License:** React Native Reusables MIT [SRC]; NativeWind MIT [SRC]; `@rn-primitives` MIT [SRC].
- **Model:** closest to shadcn: copy-owned source, primitives, `className` styling.
- **Compatibility evidence:** NativeWind’s current stable installation page documents **v4.2.7 with Expo SDK 57 support** (last updated 2026-09-14); v5 is a release candidate. **Expo 58 / RN 0.88 support is not documented** as of 2026-11-30. [SRC] `[UNV]` for this app.
- **Token parity:** NativeWind uses a Tailwind theme. The shared tokens would need a generated Tailwind preset; the app would then have two styling expressions (theme object + classes) during migration.
- **Bundle/build:** adds NativeWind, Tailwind, Reanimated/worklets, Babel preset, Metro integration. Bundle impact is not measured; must be measured in a spike. `[UNV]`
- **Risk:** a failed Expo 58 integration would block the redesign or force a rollback after screens are rewritten.

### Option B — React Native Reusables architecture + `@rn-primitives` + token styling (chosen)

Use React Native Reusables as the **reference implementation and component source**: copy the composition and API of its components, keep them in `apps/mobile/src/components/`, and style them with the existing token theme (StyleSheet). Use `@rn-primitives` packages for the behavior-heavy primitives (dialog, dropdown menu, tabs, switch, checkbox, tooltip, popover) instead of hand-rolling focus/roles.

- **License:** `@rn-primitives` MIT [SRC]; copied component patterns are MIT [SRC].
- **Model:** shadcn-like copy ownership, no Tailwind runtime, no compiler.
- **Token parity:** one styling expression — the token theme. NativeWind can be added later without changing the component API.
- **Compatibility:** plain React Native + small MIT primitive packages; no Expo 58 styling integration is required. Exact package peer ranges must be verified in the implementation spike. `[UNV]` until installed.
- **Bundle:** only the imported primitives are bundled; no Tailwind/Reanimated pipeline. Bundle impact is expected to be small but must be measured. `[UNV]`
- **Accessibility:** primitives provide roles/focus behavior; TalkBack remains `NOT VERIFIED` and must be tested on a real device.
- **Cost:** copied components must be restyled; less “free” than verbatim Reusables.

### Option C — gluestack-ui v3

- **License:** MIT [SRC].
- **Model:** a component library with its own theme/token configuration and a CLI; components are copied/synced into the project.
- **Compatibility:** v3 released 2025-09; public issues document Expo SDK 54 overlay/Reanimated breakage (e.g., Actionsheet crash, issue #3200). Expo 58 compatibility is not documented. [SRC] `[UNV]`
- **Token parity:** its own default tokens and theme config duplicate `@workshop-pos/design-tokens`; mapping is possible but adds a second system.
- **Bundle:** benchmark claims are vendor-published (1000 components, iPhone 15); no independent measurement for this app. [SRC] `[UNV]`
- **Why not:** second theme system, overlay instability evidence, and the redesign does not need its broad component set.

### Option D — Tamagui

- **License:** MIT (core and UI packages); the optional theme builder is a paid service and is not required. [SRC]
- **Model:** universal styling + compiler + theme system; strong web/native parity and performance claims.
- **Compatibility:** Tamagui 2 was announced as a release candidate in Dec 2025, reached GA in Feb 2026, and Tamagui 3 was announced in Jul 2026; Expo 58/RN 0.88 compatibility for this app is still not verified. [SRC] `[UNV]`
- **Token parity:** Tamagui’s theme/token system would duplicate or wrap the shared tokens; the compiler becomes a build dependency.
- **Bundle/build:** the compiler and configuration add complexity for a single-platform (Android) app whose web surface is a separate Next.js app.
- **Why not:** over-engineered for this product; migration cost and a second design-system runtime outweigh the performance benefit. The GA/v3 timeline does not change that tradeoff.

### Option E — Owned primitives only

Keep and grow the current hand-written primitives; no new dependency.

- **License:** MIT (project code).
- **Model:** maximum control, minimum bundle.
- **Risk:** every dialog, menu, tabs, switch, and focus trap is hand-rolled; accessibility regressions are likely and expensive to test. The redesign adds overlays (printer failure sheet, conflict decision) where focus management matters.
- **Why not as the only option:** it is the fallback if `@rn-primitives` fails the spike, but it should not be the default for behavior-heavy controls.

## 4. Evaluation

| Criterion | A. Reusables + NativeWind | B. Reusables architecture + primitives + tokens | C. gluestack-ui | D. Tamagui | E. Owned only |
|---|---|---|---|---|---|
| License / transferability | MIT / MIT / MIT | MIT / MIT | MIT | MIT (paid builder optional) | Project MIT |
| Expo 58 / RN 0.88 evidence | Not documented (NativeWind 4.2.7 = Expo 57) | No styling integration; primitive peers to verify | Not documented; SDK 54 overlay issue | Not verified | N/A |
| One token source | Requires Tailwind preset; two expressions during migration | **Yes** | No (own theme) | No (own theme) | **Yes** |
| Copy ownership | **Yes** | **Yes** | Partial (CLI-synced) | No (runtime components) | **Yes** |
| Accessibility primitives | `@rn-primitives` | `@rn-primitives` | Built-in | Built-in | Hand-rolled |
| Bundle/build complexity | High (Babel/Metro/Tailwind/Reanimated) | **Low–medium** | Medium | High (compiler) | **Low** |
| Migration cost | High (all styles → classes) | Medium (copy + restyle) | High (new theme + components) | High | Low–medium |
| Web parity | Strong via NativeWind | Token parity; web is separate | Strong | Strong | Token parity |
| Maintenance after handover | Tailwind + NativeWind + Reusables | Plain RN + small primitives | Library + theme config | Compiler + theme system | Plain RN |
| Verdict | **Spike target** | **Fallback** | Rejected | Rejected | Fallback |

## 5. Decision

**Founder-selected path (2026-11-30): run the spike first; Option B is the fallback.**

The founder chose **spike-first**: test React Native Reusables + NativeWind on the real Expo 58 / RN 0.88 / React 19.3 stack before migrating screens. If the spike passes, Option A becomes the target; if it fails, adopt Option B below. No dependency is installed in this phase.

1. **Spike (Option A):** in a throwaway branch, install NativeWind + React Native Reusables + `@rn-primitives`, verify Expo 58/RN 0.88/React 19.3, token mapping from `@workshop-pos/design-tokens`, dark mode, font loading, Android debug build, focus/back behavior, bundle/APK delta, cold start, and typecheck. Record the result in `docs/STATUS.md`.
2. **Fallback (Option B):** if the spike fails, use copy-owned Reusables-style components with `@rn-primitives` and the existing token theme; no Tailwind runtime.

3. **Component model (fallback):** copy-owned components in `apps/mobile/src/components/`, following React Native Reusables’ composition and API. The source is restyled with `@workshop-pos/design-tokens`; no Tailwind `className` is required.
4. **Behavioral primitives (both paths):** add only the `@rn-primitives` packages needed by the redesign (initial set: dialog/alert-dialog, dropdown-menu, tabs, switch, checkbox, tooltip, popover). Pin versions and verify peer ranges against Expo 58 / RN 0.88 in a spike. Do not add the full set speculatively.
5. **Icons:** keep **Lucide React Native** (ISC, already installed) for all product icons. Use platform-native system chrome (Android share sheet, keyboard, system back) as the OS supplies it. Do **not** add SF Symbols (Apple license, iOS-only, not transferable) or a second icon family (Material Symbols / `@expo/vector-icons`).
6. **Native controls:** evaluate `@expo/ui` only for a native bottom sheet/picker spike if the owned sheet fails accessibility or platform-feel review. It is not the base component system and is not adopted in the first migration. `@expo/ui` is MIT, SDK 58. Its native Jetpack Compose/SwiftUI primitives are Android/iOS/tvOS; the SDK also documents a `universal` subset that can run on web. Either way it is a native-host component set, not a token-based styling system, so it is not a replacement for the Meja component layer. [SRC]
7. **NativeWind:** the spike decides. If it passes, adopt it; if not, defer. The redesign does not depend on it.
8. **No dependency is installed in this design phase.** The implementation brief owns the install, license-inventory update, and verification.

### Why this is still “React Native Reusables”

React Native Reusables’ value is the **pattern**: copy-owned, composable, primitive-backed components with a shadcn-like API. Option B keeps that pattern and drops only the Tailwind styling layer, because the repository already has a typed token theme and the brief forbids a second styling system. If the NativeWind spike passes, the same component APIs can switch their internals to `className` without changing screens.

## 6. Icon strategy

| Need | Choice | Reason |
|---|---|---|
| Product actions (cart, list, box, search, plus, printer, share…) | Lucide React Native, 1.75 px stroke, 20/24 px | Already installed; ISC + Feather MIT; consistent with web Lucide; tree-shakeable imports. |
| Navigation tabs / rail | Lucide | Same family on phone, tablet, and web; no platform-specific glyph drift. |
| Android system chrome | OS-provided | Share sheet, keyboard, system back; do not redraw. |
| iOS-specific controls (future) | OS-provided SF Symbols only inside native controls, if the app ever ships iOS | SF Symbols are Apple-licensed and iOS-only; they are not a cross-platform product icon set. Do not add `expo-symbols` for product icons. |
| Material Symbols | Not adopted | A second family would break visual parity and add a dependency for no task benefit. |

Icon rules: icon-only buttons always have a Bahasa Indonesia accessible name; decorative icons are `aria-hidden`; icons never replace a status label; no emoji.

## 7. Consequences

**Positive**

- One token source; the web and mobile visual language can converge without a Tailwind bridge.
- No compiler/runtime styling dependency on the critical path; lower cold-start risk.
- Copy-owned components can be changed by the buyer.
- Accessibility behavior is delegated to focused primitives rather than hand-rolled overlays.

**Negative / risks**

- More restyling work than copying Reusables verbatim.
- `@rn-primitives` peer compatibility with Expo 58/RN 0.88 is unverified until the spike; if it fails, fall back to owned primitives for the affected overlay only.
- NativeWind may become the better long-term choice; the ADR deliberately keeps that door open.
- TalkBack behavior of copied components is not proven; real-device testing remains required.

**Mitigations**

- Spike order: install one primitive (dialog) in a branch, run Android debug build, verify focus/back behavior, bundle delta, and typecheck. Only then add the rest.
- Keep overlay behavior behind a small project wrapper (`AppDialog`, `AppSheet`, `AppMenu`) so a primitive swap is bounded.
- Record every new package in `docs/ops/license-inventory.md` with SPDX, evidence URL, date, tier, and transferability before merge.
- Measure Metro bundle/APK delta and cold start in the implementation phase; do not claim a number now.
- Supply chain: UI-only runtime packages; no new native modules beyond the existing Expo modules; versions pinned; every package recorded in `docs/ops/license-inventory.md` and `scripts/license-report.sh` green before merge.

## 8. Rejected alternatives

| Alternative | Reason |
|---|---|
| React Native Reusables + NativeWind **now** | NativeWind stable documents Expo 57, not 58; v5 is RC. Adopting it before a spike would put the redesign on an unverified build integration. |
| gluestack-ui v3 | Second theme system; Expo 54 overlay/Reanimated issue is public evidence of integration fragility; Expo 58 unverified. |
| Tamagui 2 | Compiler + theme system duplicate the existing tokens; over-engineered for an Android-first app with a separate Next.js web surface. |
| Owned primitives only | Re-implements focus management and overlay behavior; higher accessibility risk for the new sheets and menus. |
| SF Symbols / `expo-symbols` | Apple license, iOS-only, not transferable to Android or web. |
| Material Symbols / `@expo/vector-icons` | Second icon family; Lucide already covers the product set and matches the web. |
| `@expo/ui` as the base | Native host boundaries; native primitives are Android/iOS/tvOS (a universal subset can run on web), not a token-based design system; unnecessary for the shell. Selective spike only. |

## 9. License and transferability record (to add at implementation)

| Package / asset | SPDX | Tier | Evidence | Status |
|---|---|---|---|---|
| `@rn-primitives/*` | MIT | runtime | https://github.com/roninoss/rn-primitives (LICENSE, accessed 2026-11-30) | Proposed; add to inventory before install |
| React Native Reusables source | MIT | source reference | https://github.com/founded-labs/react-native-reusables (LICENSE) | Copied patterns only; retain notice if source is copied |
| `lucide-react-native` | ISC (+ Feather MIT for derived icons) | runtime | Already in `THIRD_PARTY_NOTICES.md` | Keep |
| NativeWind | MIT | deferred | https://github.com/nativewind/nativewind | Not installed |
| gluestack-ui | MIT | rejected | https://gluestack.io | Not installed |
| Tamagui | MIT | rejected | https://tamagui.dev | Not installed |
| `@expo/ui` | MIT | optional spike | https://docs.expo.dev/versions/latest/sdk/ui/ | Not installed |
| SF Symbols | Apple license | rejected | https://developer.apple.com/sf-symbols/ | Not used |

The repository license report must stay green. No GPL/AGPL/SSPL/FSL runtime dependency is introduced.

## 10. Implementation plan (next brief, not this phase)

1. **Spike (1 day):** create a throwaway branch; install NativeWind + React Native Reusables + `@rn-primitives/dialog`/`tabs`; build Android debug; verify Expo 58/RN 0.88/React 19.3, token mapping, open/close/back/focus, dark theme, font loading, typecheck, and bundle/APK delta. Record results in `docs/STATUS.md`. If green, adopt A; otherwise adopt B.
2. **Token bridge:** no new palette. Add only the token names proposed in `docs/ui/cross-platform-redesign.md` (ticket surface, counter bar, type steps) to `tokens.json` and regenerate.
3. **Primitive wrappers:** `AppDialog`, `AppSheet`, `AppMenu`, `AppTabs`, `AppSwitch`, `AppCheckbox`; all consume the theme and expose Bahasa labels.
4. **Screen migration order:** Jual (product grid + cart panel/sheet), Keranjang, Bayar, Struk, Pesanan, Konflik, Stok, Lainnya, Masuk/Kunci.
5. **Tablet:** rail + two-pane behind width breakpoints; no separate brand.
6. **Verification:** focused Jest/RNTL tests, real-device smoke on the Infinix, TalkBack **NOT VERIFIED** unless a real AT session is run, contrast/touch-target checks, and `scripts/check.sh` once on the frozen candidate.

## 11. Open questions for the founder

1. **Answered 2026-11-30:** run the NativeWind/Reusables spike first; Option B is the fallback.
2. **Answered 2026-11-30:** the spike is the first task of the implementation brief, not a separate design phase.
3. Does the buyer need iOS later? If yes, the icon/native-control strategy needs an iOS pass; if Android-only, the current decision is sufficient.

---

## 12. Spike result and decision (2026-12-01)

The blocking spike ran on the production stack (Expo 58.1.0, React Native 0.88.1, React 19.3.1, new architecture) with `nativewind@4.2.7`, `tailwindcss@3.4.17`, and React Native Reusables-style `className` wiring.

| Check | Result |
|---|---|
| Install + peer resolution | Pass. NativeWind pulled React Native Reanimated 4.8.0, Worklets 0.14.0, Gesture Handler 3.5.0, and 44 packages total. |
| TypeScript strict (`tsc --noEmit`) | Pass. |
| Android debug build (`./gradlew :app:assembleDebug`) | Pass in 9m32s; 403 tasks. Generated `app-debug.apk` 267,809,493 bytes (debug, JS served by Metro). |
| Android Hermes bundle | 7,858,661 bytes vs 6,620,492 bytes without NativeWind: **+1,238,169 bytes (+18.7%)**. |
| Token mapping from `@workshop-pos/design-tokens` | Not used. NativeWind requires a generated Tailwind preset, which would create a second styling expression beside the typed theme. |
| Dark/light and font loading | Bundle-level only; no rendered-device evidence. |
| Dialog open/close/back/focus | Not exercised on a device. |
| Cold start on the 2 GB Android 8 target | **NOT VERIFIED** — no real device was connected; no emulator was used. |

**Decision: Option B.** The spike proved build compatibility but could not satisfy the full ADR gate (cold start and device-level dialog behavior). Option B keeps one styling expression (the typed token theme), avoids 44 packages and a 1.18 MiB bundle increase, and still uses `@rn-primitives/dialog` for the behavior-heavy cart sheet. Reanimated/Worklets/Gesture Handler remain present as transitive dependencies of expo-router itself; the spike did not remove them, it only avoided adding NativeWind/Tailwind on top. NativeWind remains a future option because the component APIs do not expose Tailwind classes to screens. `@rn-primitives/tabs` was tested in the spike but is not a production dependency; expo-router owns navigation tabs.

License evidence for the retained packages is in `docs/ops/license-inventory.md` §1 and §9.
