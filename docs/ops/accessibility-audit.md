# Accessibility Audit — Workshop POS

| Field | Value |
|---|---|
| Status | WP8 manual WCAG 2.1 AA evidence; not a legal certification |
| Date | 2026-12-08 |
| Branch | `feat/wp8-ui-library-compliance` (working tree, not committed) |
| Build | Disposable production Compose projects `wp8-a11y` (QA-1) and `wp8-qa2` (QA-2 re-verification), targets `web`, `migrate`, `tools`; Caddy `:80` on host ports 8090 and 8093 |
| Seed | One synthetic Owner + demo seed; `example.com` accounts only |
| Tooling | Lighthouse 12.8.2 / Chrome 158.0.8127.108; Playwright 1.65.2 / Chrome for Testing 159.0.8154.6 |
| Result | Lighthouse **8/8 ≥ 0.90**; structural/label/table/reflow checks pass; **A11Y-1–A11Y-4 fixed and re-verified, no open P2**; P3 residuals documented (§5) |

> This audit records observed browser evidence on a disposable production build. It is not a
> full WCAG conformance audit, a screen-reader certification, or legal advice. Dark-mode contrast
> was not measured by Lighthouse; see the limitations in §7.

## 1. Method and environment

- Disposable Compose project `wp8-a11y` built from the repository `Dockerfile` production
  targets. Caddy served HTTP on `localhost:8090` (host mapping `8090 -> 80`); the web container
  was published on `8092` and reached through Caddy. The project, database volume, and seed were
  created for this audit and are removable.
- Isolated database and volumes; synthetic demo seed (`SEED_DEMO_DATA=true`) and a one-time
  synthetic Owner (`owner@example.com`). No repository `.env` or tracked file was used for the
  seed.
- Seed result: **2 outlets, 3 customers, 3 vehicles, 4 parts, 23 transactions, 18 payments**;
  demo report reconciliation variance `0.00` for both outlets.
- `/api/health` returned **200** with `{"data":{"status":"ok","database":"ok"}}`. Owner login
  returned a `__Secure-workshop-pos.session_token` cookie (`Secure`, `HttpOnly`, `SameSite=Lax`);
  `/api/v1/me` returned **200** with `isOwner: true`.
- Lighthouse ran on 2026-12-07T18:11:00Z in **light mode only**, with the Owner cookie supplied
  as a request header. Threshold unchanged: accessibility score **≥ 0.90**.
- Manual checks used Playwright 1.65.2 with Chrome for Testing 159.0.8154.6:
  - real keyboard `Tab` / `ArrowRight` / `Enter` / `Escape` events;
  - viewports **1440×900** and **390×844**;
  - light theme and dark theme toggled through the visible user-menu item;
  - 200% reflow probe at **640×450 CSS px**;
  - DOM-visible interactive elements and table semantics checked on every audited page.
- **QA-2 re-verification (2026-12-08):** a second disposable project, `wp8-qa2`, was built
  from the same production targets with a fresh PostgreSQL volume and seed. Caddy served HTTP
  on `localhost:8093` (web container `8094`). Seed counts and reconciliation matched QA-1
  exactly (2 outlets, 3 customers, 3 vehicles, 4 parts, 23 transactions, 18 payments, variance
  `0.00`). Lighthouse **12.8.2 / Chrome 158.0.8127.108** reran the same eight URLs on
  **2026-12-07T18:44:15Z** in light mode with mobile emulation (form factor `mobile`,
  412×823, DSF 1.75) and the Owner cookie header. The focused focus/ARIA checks below were
  repeated independently with Playwright on the production build, not taken from the builder.
- No test threshold, Lighthouse rule, or lint rule was suppressed or weakened.

## 2. Lighthouse accessibility (QA-observed)

| Page | Score | Residual |
|---|---:|---|
| `/login` | 1.00 | — |
| `/dashboard` | 0.98 | `heading-order` |
| `/transactions` | 1.00 | — |
| `/transactions/22e6fcea-d633-416e-9495-322ff6a0d73c` | 0.98 | `heading-order` |
| `/purchasing/purchase-orders` | 1.00 | — |
| `/purchasing/payables` | 1.00 | — |
| `/reports` | 0.98 | `heading-order` |
| `/settings/outlets` | 1.00 | — |

QA-2 reran all eight URLs after the A11Y-1–A11Y-4 fixes with the same Lighthouse 12.8.2 method
(light mode, mobile emulation, Owner cookie; 2026-12-07T18:44:15Z) and observed the same scores,
with `/settings/outlets` improved from **0.95 → 1.00**. `aria-valid-attr-value` no longer fails
on any audited URL because every Tabs trigger’s `aria-controls` now resolves. All eight URLs met
the threshold; findings were not suppressed. The only remaining score loss is `heading-order`
(A11Y-5, P3): `CardTitle` renders `h3` under an `h1` on `/dashboard`, `/reports`, and
`/transactions/<id>`. QA-2’s fresh seed produced its own detail id
(`/transactions/73409b93-af70-4d69-a543-2b1b35be3694`); the audited template and score are the
same.

## 3. Manual checks

| ID | Check | Result | Observed evidence |
|---|---|---|---|
| M1 | Owner session and health | **PASS** | Health 200; Owner login 200; session cookie `Secure` + `HttpOnly` + `SameSite=Lax`; `/api/v1/me` 200 |
| M2 | Login keyboard order + visible focus | **PASS** | Email → Password → Show password → Submit; programmatic focus order and labels observed |
| M3 | Skip link and main landmark | **PASS** | First `Tab` focused **“Lewati ke konten utama”**; `Enter` focused `main#main-content` |
| M4 | Landmarks and headings | **PASS** | Every audited page: one `main`, one `h1`, at least one `nav` at 1440 and 390, light and dark |
| M5 | Accessible names | **PASS** | 0 unlabeled visible interactive nodes on all audited pages at both widths and both themes |
| M6 | Table semantics | **PASS** | Visible data tables have a non-empty caption, all `th` `scope="col"`, and a named `role="region"` scroll container (“Tabel yang dapat digulir”). Hidden print tables are excluded |
| M7 | Dialog (field form) | **PASS** | “Outlet baru” dialog: role `dialog`, accessible name “Outlet baru”, focus moved inside to `#outlet-code`, `Escape` closed it and returned focus to the “Outlet baru” trigger (`document.activeElement` = trigger `BUTTON`, not `BODY`; QA-2) |
| M8 | AlertDialog | **PASS** | “Nonaktifkan supplier” opens `role="alertdialog"`; initial focus is the cancel `BUTTON` inside the dialog, 25 consecutive `Tab` presses stayed inside `[role="alertdialog"]`, and `Escape` returned focus to the trigger. The dialog was not confirmed, so the synthetic supplier stayed active |
| M9 | Select keyboard | **PASS** | Payables status combobox opens a 5-option listbox, keyboard selection updates the visible trigger and the named native `select` (`all` → `unpaid` for “Belum dibayar”) |
| M10 | Tabs keyboard | **PASS** | Settings tabs expose 3 `role="tab"` triggers with `aria-current="page"`; `ArrowRight` moved focus and activated `/settings/staff`, then `/settings/mechanics`; `Enter` kept the active route |
| M11 | Command/picker | **PASS** | Customer search popover exposes a named listbox (“Suggestions”) with one matching `role="option"`; no raw result buttons |
| M12 | Mobile Sheet | **PASS** | At 390 the navigation trigger opens a named Sheet dialog, focus moved inside, `Escape` closed it and returned focus to the header `SidebarTrigger` (`data-sidebar="trigger"`, accessible name “Buka atau tutup navigasi”; QA-2) |
| M13 | 1440/390 page overflow | **PASS** | No page-level horizontal overflow on any audited page in light or dark; tables scroll inside their named region |
| M14 | Dark mode structure | **PASS** (contrast **OPEN**) | Theme item set `dark` and persisted; same landmarks, labels, and zero page overflow at both widths. Contrast was not measured |
| M15 | 200% reflow | **PASS** | At 640×450, `/transactions` and `/transactions/new` had `scrollWidth = clientWidth = 640`; no clipped critical control |
| M16 | Sidebar keyboard and persistence | **PASS** | Trigger collapsed the desktop sidebar; reload kept `data-state="collapsed"`; `Ctrl+B` expanded it |
| M17 | Outlet switch and RBAC navigation | **PASS** (covered by the aggregate Playwright suite) | Owner outlet form, role-filtered navigation, and cross-outlet `404` were exercised by the WP2/WP3/WP4/WP5 suites |

### Keyboard order observed

| Surface | Order |
|---|---|
| `/login` | Email → Password → Show password → Submit |
| `/dashboard` | Skip link → Outlet select → Switch outlet → Dashboard → Transactions → Customers → Inventory → Sales report links |
| `/settings/outlets` | Outlet → Staf → Mekanik tabs; `ArrowRight` activates the next tab |

## 4. Evidence commands

```sh
# Lighthouse (per URL, Owner cookie supplied via --extra-headers)
lighthouse "http://localhost:8090/dashboard" \
  --only-categories=accessibility --output=json --output-path=lh/dashboard.json \
  --extra-headers '{"Cookie":"<owner session cookie>"}'

# Manual Playwright audit (temporary scripts under /tmp, not in the repository)
node /tmp/wp8-a11y/manual-a11y.mjs   # QA-1 structural/keyboard audit
node /tmp/wp8-qa2/verify-a11y.mjs    # QA-2 focus/ARIA re-verification (13 checks)
```

The manual script asserted overflow, heading/main/nav counts, unlabeled controls, visible-table
captions/scopes/regions, dialog/alertdialog/sheet open/close, Select and Tabs keyboard behavior,
the Command picker, and the 200% reflow. It reported `FAILS: none` for those structural checks.
QA-2’s script independently asserted focus entry/return for DialogShell, the mobile Sheet and
`ConfirmActionDialog`, 25-press `Tab` containment, and `aria-controls` resolution on all five
Tabs routes; it reported **13/13 passed**.

## 5. Findings

### Resolved and re-verified by QA-2

| ID | Was | Fix under test | QA-2 evidence on the production build |
|---|---|---|---|
| A11Y-1 | P2 | `DialogShell` remembers the last focused control outside the dialog and restores it in `onCloseAutoFocus` | “Outlet baru”: open focus `#outlet-code` inside `[role=dialog]`; after `Escape` focus is the trigger `BUTTON` (“Outlet baru”), not `BODY` |
| A11Y-2 | P2 | Pinned sidebar Sheet restores focus to the header `SidebarTrigger` in `onCloseAutoFocus` | At 390×844: Sheet opens with focus inside; after `Escape` focus is the header trigger `BUTTON` with `data-sidebar="trigger"` and accessible name “Buka atau tutup navigasi” |
| A11Y-3 | P2 | `ConfirmActionDialog` uses `AlertDialogTrigger` and `AlertDialogCancel asChild` around the local cancel `Button` | “Nonaktifkan supplier”: initial focus is the cancel `BUTTON` inside `[role=alertdialog]`; 25 consecutive `Tab` presses never left the dialog; `Escape` returned focus to the trigger |
| A11Y-4 | P2 | Settings and inventory Tabs render one `forceMount` `TabsContent` per route value, so every trigger’s `aria-controls` resolves | `/settings/outlets`, `/settings/staff`, `/settings/mechanics`, `/inventory?view=katalog`, `/inventory?view=stok`: every `[role=tab]` `aria-controls` resolves to an element; Lighthouse `/settings/outlets` rose **0.95 → 1.00** and `aria-valid-attr-value` no longer fails |

No open P2 accessibility findings remain.

### Open / accepted residuals (P3)

| ID | Severity | Finding | Status / evidence |
|---|---|---|---|
| A11Y-5 | **P3** | `CardTitle` renders `h3` directly under the page `h1`, so Lighthouse reports `heading-order` on `/dashboard`, `/reports`, and `/transactions/<id>` (0.98). Best-practice rule, threshold met | **Open / accepted.** QA-2 Lighthouse reproduces the same three nodes (“Aktivitas terbaru”, “Penjualan Harian”, “Baris transaksi”); not suppressed |
| A11Y-6 | P3 | Radix Select logged “Select is changing from uncontrolled to controlled” during the QA-1 Playwright run | **Not reproduced in QA-2.** 0 occurrences across the clean full 35-test Playwright gate (337.9 s) and the focused 13-check run. The A11Y fix pass did not change any Select source, so this is recorded as no longer observed, not as a root-cause fix |
| A11Y-7 | P3 | The pinned sidebar Sheet keeps an English `sr-only` `SheetTitle` “Sidebar”; localizing it would edit official source | **Documented residual** in `docs/design/ui-library.md` → Known residuals. Not user-visible; the trigger’s own accessible name is localized |

The previous A11Y-1–A11Y-3 focus regressions against the WP7 native-dialog baseline (M7 in the
WP7 audit) are closed by the QA-2 evidence above.

## 6. Open coverage items

These are **not** reported as passed:

| Item | Status | Note |
|---|---|---|
| Dark-mode colour contrast | **OPEN** | Lighthouse contrast evidence is light-mode only; no contrast analyser was run |
| Screen-reader walkthrough | **OPEN** | No NVDA/JAWS/TalkBack/VoiceOver session was run |
| 320 CSS px / 400% reflow | **OPEN** | The 200% probe passed; 400% and 320 px were not run |
| HTTPS transport | **OPEN for this run** | The WP8 audit used Caddy HTTP on localhost; WP7 recorded HTTPS evidence. Cookie flags remained `Secure`/`HttpOnly` |
| Android app accessibility | **OUT OF SCOPE** | This audit covers the web back office only |
| `heading-order` residuals | **OPEN / accepted residual** | Best-practice rule, not suppressed; scores remain ≥ 0.90 (A11Y-5) |
| English `sr-only` Sheet title | **OPEN / documented residual** | Pinned official source; not user-visible (A11Y-7) |

## 7. Explicit limitations

- Dark-mode contrast was not measured by Lighthouse and was not measured with a contrast
  analyser in this audit. Do not read “dark mode PASS” as a contrast pass.
- Automated DOM/AX inspection and keyboard events do not replace a screen-reader session.
- The 200% check used the equivalent CSS viewport (640×450), not browser chrome zoom controls.
- No manual audit can prove full WCAG 2.1 AA conformance. Report subpages beyond the eight
  Lighthouse URLs were not exhaustively enumerated.
- The previous WP7 audit remains the record for the pre-WP8 build; its native-dialog evidence no
  longer describes this build.

## 8. Conclusion

**Lighthouse threshold met:** 8/8 URLs scored ≥ 0.90 with no rule suppression
(`/settings/outlets` now **1.00**). Structural landmarks, labels, table semantics,
Select/Tabs/Command keyboard operation, 1440/390 overflow, dark structure, and 200% reflow
passed in the tested scope.

**P2 clean:** the dialog and mobile-Sheet focus returns (A11Y-1, A11Y-2), the AlertDialog
initial-focus/`Tab` trap (A11Y-3), and the invalid Tabs `aria-controls` reference (A11Y-4) were
fixed and independently re-verified on the production build by QA-2. Remaining residuals are P3:
`heading-order` (A11Y-5, accepted) and the English `sr-only` Sheet title (A11Y-7, documented).
The Select console warning (A11Y-6) was not reproduced in the clean gate. WP7’s open items
(dark contrast, screen reader, 320/400%) remain open.
