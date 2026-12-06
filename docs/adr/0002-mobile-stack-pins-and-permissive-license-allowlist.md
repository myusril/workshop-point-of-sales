# ADR-0002 — Mobile stack pins and permissive-license allowlist expansion

| Field | Value |
|---|---|
| Status | Accepted for WP1 integration; Founder ratification requested at handover |
| Date | 2026-12-06 |
| Deciders | Integration lead; Founder ratification pending |
| Related | [ADR-0001](0001-stack-and-architecture.md), [PRD](../product/PRD.md), [license inventory](../ops/license-inventory.md), [STATUS](../STATUS.md) |

## Context

ADR-0001 chose Expo + gluestack-ui v5 for the Android app but left the exact NativeWind line unspecified. During WP1 implementation:

1. **gluestack-ui v5 requires NativeWind 5.** The stable NativeWind 4.2.7 line targets Tailwind 3 and is incompatible with the gluestack-ui v5 copy-paste components. NativeWind 5 is currently a release candidate (`5.0.0-rc.2`) with `react-native-css` `4.0.0-rc.1`.
2. **lightningcss 1.33.0 cannot parse NativeWind 5 CSS.** The Android bundle fails with `failed to deserialize; expected an object-like struct named Specifier, found ()` at `react-native-css`'s compiler. lightningcss `1.30.1` bundles the same app successfully (4,369 modules, 8.1 MB Hermes bytecode). `@expo/metro-config` resolves lightningcss from its own directory, so a `react-native-css`-scoped override is ineffective; a global downgrade would put web Tailwind 4.3.5 at risk.
3. **Expo transitive dependencies use additional permissive licenses.** `MIT-0`, `BlueOak-1.0.0`, `CC0-1.0`, `Unlicense`, and `Python-2.0` appear in the production lockfile. They are permissive/public-domain, but the original policy allowlist did not name them. Dual-license expressions such as `(BSD-3-Clause OR GPL-2.0)` must be accepted under the permissive alternative, while GPL-only expressions must fail.
4. The original brief marked founding docs out of bounds for builders. WP1 integration necessarily updated them to keep the repository truthful; this ADR records the deviation and the review needed.

## Decision

1. Pin the mobile styling stack to **NativeWind `5.0.0-rc.2`**, **react-native-css `4.0.0-rc.1`**, and **Tailwind CSS `4.1.18`**. Document the RC risk in `apps/mobile/README.md` and `docs/STATUS.md`.
2. Add a **scoped root override**: `@expo/metro-config` → `lightningcss` **`1.30.1`**. Web keeps `lightningcss` `1.33.0`. Removing the override requires re-running `npm run mobile:export` and the web build.
3. Expand the permissive allowlist with **`MIT-0`, `BlueOak-1.0.0`, `CC0-1.0`, `Unlicense`, and `Python-2.0`**. Evaluate SPDX expressions with normal precedence: `OR` passes when at least one alternative is allowed; `AND` requires every part. GPL/AGPL/SSPL-only expressions still fail.
4. Record the implementation in ADR-0001, `AGENTS.md`, `docs/ops/license-inventory.md`, and `THIRD_PARTY_NOTICES.md`. The Founder ratifies this ADR at handover; until then the pins are the only tested combination.

## WP2 amendment — Excel onboarding dependencies

WP2 adds ExcelJS `4.4.0` (MIT) for `.xlsx` template/preview/error-report/commit. It is parsed in memory only; no raw upload or row values are persisted.

- ExcelJS pulls `unzipper`; the repository pins `unzipper@0.11.6` via a root override to drop unlicensed transitive packages while keeping ExcelJS read/write covered by integration tests.
- `pako` is `MIT AND Zlib`; `Zlib` is a permissive alternative and is added to the allowlist in `docs/ops/license-inventory.md` and the audit script.
- These additions are provisional pending Founder ratification, like the earlier allowlist expansion. No GPL/AGPL/SSPL code is selected.
- If ExcelJS or `unzipper` changes break the import tests, stop and reopen this decision rather than silently changing the pin.

## Alternatives considered

| Alternative | Why rejected |
|---|---|
| NativeWind 4.2.7 (stable) | Incompatible with gluestack-ui v5; would require abandoning the approved component library |
| Global lightningcss 1.30.1 | Downgrades web Tailwind 4.3.5; unnecessary risk to the web build |
| `react-native-css`-scoped lightningcss override | The loader resolves lightningcss from `@expo/metro-config`'s directory, so the nested override is never selected |
| Exclude Expo's permissive transitive licenses as build-only | Some are runtime/build inputs for Expo; excluding them would make the audit inaccurate. The licenses are permissive/public-domain, not copyleft |
| Fail the audit on dual-licensed packages | `(BSD-3-Clause OR GPL-2.0)` is satisfiable under BSD-3-Clause; rejecting it conflates an available permissive choice with a GPL-only dependency |
| Remove Expo or gluestack-ui v5 | Violates the approved product requirement |

## Consequences

**Positive**

- The approved gluestack-ui v5 Android shell builds and its bundle is verified in the aggregate gate.
- Web and mobile keep independent lightningcss versions; the web build remains on 1.33.0.
- The license audit remains permissive-only, rejects GPL-only fixtures, and accepts dual licenses under the permissive alternative.

**Negative / accepted trade-offs**

- NativeWind 5 is a release candidate; an upstream upgrade may change the CSS compiler or require a new lightningcss pin.
- The root override is an integration detail that future workers must not remove casually.
- The allowlist is broader than the original examples; each addition is permissive/public-domain and recorded in the license inventory.

## Follow-ups

1. Track NativeWind 5 stable and lightningcss compatibility; remove the scoped override when upstream supports lightningcss 1.33+, then re-run `npm run mobile:export` and the web build.
2. Re-audit transitive licenses at every release and regenerate `THIRD_PARTY_NOTICES.md`.
3. Founder ratifies this ADR before handover; if rejected, revert the mobile pin and reopen the gluestack-ui v5 decision.

## References

- [ADR-0001 — Stack and architecture](0001-stack-and-architecture.md)
- [License inventory](../ops/license-inventory.md)
- [Third-party notices](../../THIRD_PARTY_NOTICES.md)
- [Status](../STATUS.md)
