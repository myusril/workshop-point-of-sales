# Accessibility and Locale Audit — WP9 Sign-off

| Field | Value |
| --- | --- |
| Product | Workshop POS |
| Audit date | 2026-11-28 |
| Candidate | WP9 branch `feat/wp9-handover-a11y-backup` (web/API unchanged from WP8 except docs; mobile adds the printer surface) |
| Standard | WCAG 2.2 AA (web); Android accessibility guidance, TalkBack, 48 dp targets (mobile) |
| Auditor | Automated axe sweep + keyboard/viewport tests + token contrast measurement; human review of the records below |
| Related | `docs/ui/DESIGN.md` §10, `docs/STATUS.md` §7.15/§7.17, `docs/ops/handover-evidence.md` |

This record is evidence, not a redesign. WP9 did not change the web visual system or the mobile sale path except the printer picker.

---

## 1. Web — automated WCAG 2.2 AA sweep

Tool: `@axe-core/playwright` 4.14.1, tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.

Command (from `apps/web`, disposable dev database):

```sh
npx playwright test tests/e2e/a11y.spec.ts --project=chromium
```

Observed 2026-11-28: **2 passed in 27.9 s**, zero violations.

| Surface | Result |
| --- | --- |
| `/login` | PASS — 0 axe violations |
| `/` | PASS — 0 |
| `/orders` | PASS — 0 |
| `/catalog` | PASS — 0 |
| `/customers` | PASS — 0 |
| `/vehicles` | PASS — 0 |
| `/inventory` | PASS — 0 |
| `/reports` (default) | PASS — 0 |
| `/reports?report=payment-mix` | PASS — 0 |
| `/reports?report=end-of-day` | PASS — 0 |
| `/audit` | PASS — 0 |
| `/settings` | PASS — 0 |
| `/users` | PASS — 0 |
| `/outlets` | PASS — 0 |

Open violations: **none** on these surfaces. Axe is automated and does not cover every WCAG 2.2 criterion (for example, meaningful reading order in complex tables, cognitive load, or screen-reader announcements); those remain manual/buyer acceptance items.

The first sweep attempt on the same candidate timed out in the 13-route test while a 21-minute Android Gradle build was consuming the same machine. A timeout emits no violation list, so it is neither a pass nor a violation; it is not counted. The clean rerun above (after the build finished) is the only recorded outcome; no test timeout was changed.

---

## 2. Web — keyboard, focus, reflow

Command (same environment):

```sh
npx playwright test tests/e2e/home.spec.ts tests/e2e/auth.spec.ts --project=chromium
```

Observed 2026-11-28: **10 passed in 22.5 s**.

| Check | Result |
| --- | --- |
| Login form reachable by keyboard with a visible focus ring | PASS (`auth.spec.ts:107`) |
| Guarded home redirects to login, then shows the signed-in identity | PASS (`home.spec.ts`) |
| Login at 320 px has no horizontal overflow | PASS |
| Staff screen at 320 px has no page-level horizontal overflow | PASS |
| Owner sign-in, invalid credentials, lockout, deactivated account, expired session | PASS (the rest of the auth suite) |

Focus is rendered as a 2 px ring with a 2 px offset from the WP1/WP4 shell; the login keyboard test asserts the visible ring. Sticky bars and overlays were not re-tested beyond the existing suite.

---

## 3. Web — contrast

Ratios are computed from the shipped `docs/ui/tokens.json` light palette with the WCAG 2.2 relative-luminance formula. Axe's `color-contrast` rule also passed on every route above.

| Pair | Values | Ratio | Requirement | Result |
| --- | --- | --- | --- | --- |
| Body text / canvas | `#14191B` on `#F4F5F2` | **16.20:1** | 4.5:1 | PASS |
| Secondary text / canvas | `#4A5559` on `#F4F5F2` | **7.02:1** | 4.5:1 | PASS |
| Muted text / canvas | `#5F6B66` on `#F4F5F2` | **5.07:1** | 4.5:1 | PASS |
| Link text / canvas | `#0A5B54` on `#F4F5F2` | **7.28:1** | 4.5:1 | PASS |
| White on accent | `#FFFFFF` on `#0E6E66` | **6.10:1** | 4.5:1 | PASS |
| Focus ring / surface | `#0E6E66` on `#FFFFFF` | **6.10:1** | 3:1 | PASS |
| Input/select boundary | `#7C8A83` on `#FFFFFF` | **3.61:1** | 3:1 | PASS |
| Danger text / danger background | `#A3231B` on `#FBE9E7` | **6.37:1** | 4.5:1 | PASS |
| Warning text / warning background | `#7A4A00` on `#FDF0DA` | **6.65:1** | 4.5:1 | PASS |
| Success text / success background | `#17603A` on `#E6F2EA` | **6.59:1** | 4.5:1 | PASS |
| Info text / info background | `#33474D` on `#EAF0F1` | **8.48:1** | 4.5:1 | PASS |
| Default separator | `#C9D0CB` on `#FFFFFF` | 1.57:1 | decorative only | Not used as an interactive boundary; inputs/selects use `border.strong` (WP8 fix, re-verified here) |

Dark-mode tokens were not re-measured in this run; the shipped web app is light-mode-first and OS dark mode is `NOT VERIFIED` (see §6).

---

## 4. Bahasa Indonesia sweep

- UI strings are product Bahasa Indonesia by convention; code identifiers, comments, and docs are English.
- A targeted scan of user-facing source (`apps/web/app`, `apps/web/components`, `apps/web/lib`, `apps/mobile/app`, `apps/mobile/src`, excluding tests) for English labels (`Save`, `Cancel`, `Submit`, `Loading`, `Search`, `Add`, `Edit`, `Delete`, `Error`, `Retry`, `Close`, `Back`, `Next`, `Print`, `Settings`, `Users`, `Reports`, `Audit`, `Logout`, `Sign in`, `Sign out`) returned **0 hits**.
- The new printer surface is entirely Bahasa: “Pilih printer”, “Cetak struk”, “Mencari printer…”, “Mencetak…”, “Mencetak struk…”, “Belum ada printer”, “Pasangkan printer di Pengaturan Bluetooth Android…”, “Izin Bluetooth ditolak…”, “Bluetooth mati…”, “Gagal mencetak…”, “Muat ulang”, “Tutup”.
- The back-office document title was changed from the English “Back-office — Workshop POS” to “Manajemen — Workshop POS” during this pass; the scan above was re-run afterwards and still returned **0 hits**.
- Validation/error copy for the printer path is explicit, but the hardware run found one exception: the print-failure detail is the raw Java transport string `read failed, socket might closed or timeout, read ret: -1` (English), which violates the DESIGN error-copy rule (lines 345/756) and the designed `Printer tidak terhubung.` copy (H5 in `docs/ops/handover-evidence.md` §WP9B).

---

## 5. Mobile — touch targets, labels, TalkBack

| Check | Status |
| --- | --- |
| 48 dp minimum targets in shared components | **Static PASS** — `Button` uses `theme.size.targetMobile`; `IconButton` and `TextLink` enforce the same minimum; the new printer rows use `theme.size.targetMobile` and the modal buttons reuse `Button` |
| Primary action 56 dp | **Static PASS** — `theme.size.primaryMobile` is used by primary `Button` |
| Accessible names on the printer picker | **PASS (RNTL)** — each printer row exposes `Cetak ke <name>` plus the address as a hint; `Muat ulang`/`Tutup` have explicit labels |
| Modal semantics and focus | **Static PASS** — the sheet is `accessibilityViewIsModal`, the title is focused when it opens, the scrim is not an accessibility target, and focus returns to the “Cetak struk” button on close. Device announcement order is **NOT VERIFIED** |
| State exclusivity | **PASS (RNTL)** — searching, printing, empty, and permission/adapter error are separate states; “Belum ada printer” is shown only for a successful empty result; the refresh action says “Mencari printer…” while discovering and “Mencetak…” while printing |
| Long content | **Static PASS** — the sheet body scrolls inside an 85% height cap while the action row stays pinned; a 10-printer/font-scale run is **NOT VERIFIED** (the hardware run did not build a 10-printer list) |
| Receipt preview | **PASS (code review)** — the preview no longer replaces its content with the label “Pratinjau struk”; TalkBack can read the receipt rows. Device announcement quality is **NOT VERIFIED** |
| Primary action hierarchy | **PASS** — “Cetak struk” is the primary action and appears above the secondary share/PDF buttons, matching DESIGN §7.6 |
| Screen-reader/TalkBack labels on the sale and receipt path | **NOT VERIFIED (founder-directed stop, 2026-11-30)** — TalkBack was enabled on the attached Infinix X6882 and the missing TTS engine default was fixed, but the founder then asked for TalkBack to be turned off before any counter flow was walked. No label/role/announcement/48 dp result is claimed. The app-level labels quoted above remain static/RNTL evidence only |
| Printer picker names vs hardware announcements | **PARTIAL (static/visual only)** — RNTL names are `Cetak ke RPP02N` and `Tutup`/`Muat ulang`; the screenshot shows the row text `RPP02N`, and the same list included a bonded non-printer wearable as `Cetak ke <bonded wearable>` (H4). No screen reader was active during the hardware run, so the actual announcements are **NOT VERIFIED** |
| System font scaling / large text | **NOT VERIFIED** — the run used the device's `0.85` scale (whether OEM default is not verified); 1.0 and 200% scaling were not captured |
| 48 dp measured on device | **NOT VERIFIED** — the hardware run did not measure targets under TalkBack; the values above remain static/RNTL |
| 58/80 mm receipt preview | **PASS (unit/DOM) but contradicted on 58 mm** — tests cover the designed 35/48 columns; the real 58 mm printer prints 32, so the preview does not match the paper (H1) |
| Direct Bluetooth printing | **PASS with defects (58 mm), 80 mm NOT VERIFIED** — one `RPP02N`/EP5859 V2 58 mm printer bonded and printed four receipts (2.41–5.16 s); the paper shows wrapped totals (35-column template on a 32-column printer) and accented characters as `?`. See `docs/ops/handover-evidence.md` §WP9B and `docs/STATUS.md` §7.37 |

No emulator or AVD was created or used.

### 5.1 Real-device pilot addendum (2026-12-01, non-TalkBack only)

Measured on the attached Infinix X6882, Android 14, 360 × 820 dp, during the Meja v6 pilot (`docs/STATUS.md` §7.44). This addendum records visual/touch observations only; **it is not a TalkBack or accessibility sign-off**.

| Check | Observed |
| --- | --- |
| Primary action target | Login submit node measured 168 px tall at 480 dpi = **56 dp**; the control text fits and the button is a single line at 360 dp |
| Narrow-screen clipping | No horizontal clipping observed on the visited login, Beranda, Jual/cart/sheet, payment, receipt, Pesanan/detail, conflict, Stok, Pelanggan, Kendaraan, or picker screens; an accidental 12-digit tender value rendered in full inside the hero without horizontal truncation. **Vertical clipping exists on the payment screen** (keypad bottom row and `Tambahkan pembayaran` below the fold), recorded as defect D2 in `docs/STATUS.md` §7.44 |
| Receipt preview | Device preview read `58 mm · 32 kolom`; 32-dash rules and right-aligned amounts were visible, and the same text was extracted from the generated PDF. Physical paper legibility is **NOT VERIFIED** |
| Printer picker | Android 12+ Bluetooth permission prompt appeared before the list; with Bluetooth off, the picker showed a distinct Bahasa error and `Muat ulang` (read from the accessibility hierarchy; no screenshot retained). No screen reader was active |
| TalkBack | **NOT VERIFIED** — excluded by the founder; no labels/roles/focus/announcement/48 dp attestation is claimed from this run |
| 48 dp across all controls | **NOT MEASURED** — only the login primary control was measured; the rest remain static/RNTL evidence |

The pilot also found a data-visibility defect (D1: cached order rows disappear after opening a detail) with no accessibility claim; it is recorded in `docs/STATUS.md` §7.44.

---

### 5.2 D1-D4 fix 360 dp re-check addendum (2026-12-01, non-TalkBack only)

Measured on the attached Infinix X6882, Android 14, 360 × 820 dp, during the D1-D4 fix task (`docs/STATUS.md` §7.45). Visual/touch observation only; **not a TalkBack or accessibility sign-off**.

| Check | Observed |
| --- | --- |
| Payment keypad at 360 dp | All four 56 dp key rows and `Hapus semua` rendered above the pinned action bar; no vertical clipping in the default payment state after the compact hero and pinned apply action |
| Pinned action bar | `Batal` + the apply-tender/`Bayar` action remained visible; `Masukkan jumlah` was disabled with a visible label reason until digits were entered; `Uang pas` enabled `Tambahkan pembayaran`, and applying it enabled `Bayar Rp 277.500` |
| Payment money truth | After applying a Rp 300.000 cash tender for a Rp 277.500 bill, the hero showed `Diterima Rp 300.000` / `Kembalian Rp 22.500`; the tender row and settle notice agreed |
| Persistent offline status | `Offline` rendered in the payment job strip; the detailed offline explanation is not repeated elsewhere on this screen |
| Beranda KPI/action list | `Perlu tindakan 1` rendered above the `Stok menipis` row |
| Add-to-cart live region | `Kampas rem depan ditambahkan. Total Rp 277.500.` matched the cart bar |
| Target sizes | 56 dp keypad/method/primary actions and 48 dp secondary controls remain from the shared tokens; not independently measured under TalkBack |
| TalkBack | **NOT VERIFIED** — excluded by the founder; no focus/announcement/48 dp attestation from this run |
| System font scaling / large text | **NOT VERIFIED** — the hero uses `numeric.xl` with fit-to-width (`adjustsFontSizeToFit`, `minimumFontScale` 0.7) so long values shrink rather than clip, but 200% scaling was not exercised |
| 80 mm / tablet / iOS | **NOT VERIFIED** — no hardware/device class in this run |

---

### 5.3 Final phone/web pilot addendum (2026-12-01, non-TalkBack only)

Measured on the attached Infinix X6882, Android 14, 360 × 820 dp, during the final pilot (`docs/STATUS.md` §7.47). Visual/touch and automated web observations only; **not a TalkBack or accessibility sign-off**.

| Check | Observed |
| --- | --- |
| Web axe | Playwright + axe on Chromium: 7 tests passed. **96** analyses total: **80** across 320/390/768/1024/1440 (60 named `web-parity` + 20 transient supplemental) and **16** at the default 1280 × 720 (`a11y`), **0 violations**. **90** page-overflow checks, **0** nonzero; 60 parity-route target checks used a ≥43.5 px assertion (the 44 px floor) |
| Font scale `1.0` | **PASS on three surfaces** — Beranda, Jual, and payment rendered without clipping; all four keypad rows, `Hapus semua`, and the pinned `Batal` / `Masukkan jumlah` bar were visible at 360 × 820 dp. Pesanan and the other phone surfaces were not opened at 1.0 |
| Font scale `1.15` | **FAIL (D5)** — payment's 4th keypad row (`000`/`0`/backspace) sits below the fold at rest, its cards are cut at the viewport edge, and `Hapus semua` is off-screen; no scroll cue is visible. The pinned bar does not overlap the `0` key (bar y=2256, key bottom y=2217); whether a swipe brings the row fully above the bar is **NOT VERIFIED**. Beranda and Jual remained readable; Pesanan, Stok, Pelanggan, Kendaraan, pickers, receipt, and sync queue were not exercised at 1.15. A separate fix brief has been created (`.brief/fix-d5-payment-font-scale.md`) |
| Font scale `0.85` | Current device value and restored afterwards; the main flow matrix ran at this scale. Whether it is the OEM default is **NOT VERIFIED** |
| Touch targets during the flow | Not independently re-measured under TalkBack. The pinned bar was tapped at 1.15 (`Batal`); keypad digits were not exercised at 1.15, so keypad operability at that scale is **NOT VERIFIED** |
| Mechanic four-tab variant | **NOT EXERCISED** — only the Owner five-tab shell was signed in; the role-dependent shell without Jual remains **NOT VERIFIED** |
| Login with the IME open | **NOT VERIFIED** — the flow completed after dismissing the keyboard; whether `Masuk` is reachable with the keyboard still open was not tested |
| 58 mm receipt | Preview read `58 mm · 32 kolom` with right-aligned totals and `Tunai diterima`/`Kembali`; physical paper alignment/cut/legibility **NOT VERIFIED** (no observation). A physical observation brief is ready (`.brief/final-58mm-paper-observation.md`) |
| Printer picker | Only the bonded printer-class `RPP02N` was listed; the Android 12+ nearby-devices prompt appeared before the list |
| Tablet | **NOT VERIFIED / buyer acceptance** — rail/two-pane at ≥768 dp, tablet touch ergonomics, and tablet font scaling were not exercised; no emulator or resolution simulation and no layout claim. Founder decision 2026-12-01: accepted as buyer acceptance, not a release gate |
| TalkBack | **NOT VERIFIED** — excluded by the founder; no focus/announcement/48 dp attestation from this run |
| 80 mm | **NOT VERIFIED** — no hardware and no claim |

---

### 5.4 D5 payment font-scale fix (2026-12-01)

Re-measured on the same attached Infinix X6882 (Android 14, 360 × 820 dp) after `apps/mobile/app/jual/bayar.tsx` was changed. Visual/touch observation only; **not a TalkBack sign-off**.

| Check | Observed |
| --- | --- |
| `font_scale 1.15` payment | **PASS** — above scale 1.0 the 56 dp keypad and `Hapus semua` are pinned above the action bar: all four rows at 1293–2037 px, `Hapus semua` at 2061–2205 px (full 48 dp), action-bar box at 2220 px. The tender/method/reference/quick details scroll with a visible “Geser detail pembayaran…” cue when they overflow; the cue and keypad were observed with Transfer and a partial tender, and the cue cleared when switching back to Tunai |
| Payment behavior at 1.15 | Partial tender Rp 50.000 → `Uang pas` → `Diterima Rp 277.500`, `Kembalian Rp 0`, settled notice, enabled `Bayar Rp 277.500`. Money copy and formulas unchanged |
| `font_scale 1.0` / `0.85` | **PASS** — unchanged single-scroll layout; `Hapus semua` fully visible at both scales (2067–2211 px at 1.0; 2015–2159 px at 0.85). Device restored to `0.85` |
| Regression | `payment-font-scale-115.test.tsx` fails on the pre-fix tree (final 6-test version: 4 failed / 2 passed — `payment-details` ×3, `payment-keypad` ×1) and passes after (6 tests); full mobile suite 35 suites / 239 tests |
| Limits | **NOT VERIFIED** — TalkBack, >1.15 scales, tablet, 80 mm, hero display of very large tenders, and other phone surfaces at 1.15. The detail region may show a partially visible next control at rest with the cue; the keypad itself is never cut |

---

## 6. Not verified / limits

- Real Android device TalkBack: the device was attached (Infinix X6882, Android 14) and TalkBack was enabled, but the founder directed it off before a flow walk; focus order, announcement order, and 48 dp measurement under TalkBack remain **NOT VERIFIED**. Device settings were restored.
- Real 58/80 mm printers: one 58 mm `RPP02N`/EP5859 V2 (firmware 6007) was bonded and printed four receipts. Pairing, permission-denied, adapter-off, and failure states were observed; 80 mm is **NOT VERIFIED** (no hardware). The 58 mm paper showed wrapped totals (35-column template on a 32-column printer) and accented characters as `?`; see `docs/ops/handover-evidence.md` §WP9B and `docs/STATUS.md` §7.37. `DIBATALKAN` was not exercised.
- Modal focus trap/return timing, TalkBack announcement order, 10-printer lists, and 200% font scaling inside the sheet. The static contract is implemented; these behaviors need a TalkBack/font-scale session.
- Firefox, WebKit, iOS Safari, and OS dark mode on the web.
- Screen-reader announcement quality beyond axe's automated checks.
- 200%/400% browser zoom and sticky-bar focus occlusion beyond the existing 320 px/keyboard tests.

These are not silently accepted as passed. M3 web sign-off is clean; mobile sign-off is conditional on the buyer's device/printer pilot.
