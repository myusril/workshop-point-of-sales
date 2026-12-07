# Accessibility Audit — Workshop POS

| Field | Value |
|---|---|
| Status | WP7 manual WCAG 2.1 AA evidence; not a legal certification |
| Date | 2026-12-07 |
| Branch | `feat/wp7-hardening-handover` |
| Build | Production Compose targets (`web`, `migrate`, `tools`) behind Caddy TLS |
| Seed | Synthetic Owner + demo seed; `example.com` accounts only |
| Tooling | Playwright 1.65.2 / Chromium 159.0.8154.6; Lighthouse 12.8.2 / Chrome 158.0.8127.108 (QA run) |
| Result | Lighthouse threshold met **8/8**; manual checks **pass** in tested scope after one reflow fix; open coverage items listed in §5 |

> This audit records observed browser evidence on a disposable production build. It is not a
> full WCAG conformance audit, a screen-reader certification, or legal advice. Dark-mode contrast
> was not measured by Lighthouse; see the explicit limitation in §6.

## 1. Method and environment

- Disposable Compose project `wp7-a11y`, built from the repository `Dockerfile` production
  targets. Caddy served HTTPS for `localhost` with a private CA; the browser used
  `ignoreHTTPSErrors`.
- Isolated host ports; disposable PostgreSQL volume; synthetic demo seed (`SEED_DEMO_DATA=true`)
  and a one-time synthetic Owner. The disposable environment file and backups lived outside the
  repository with owner-only permissions and were removed after the audit.
- Seed result: **2 outlets, 3 customers, 3 vehicles, 4 parts, 23 transactions, 18 payments**;
  demo report reconciliation variance `0.00` for both outlets.
- `/api/health` returned **200** over Caddy HTTPS with `{"data":{"status":"ok","database":"ok"}}`.
  Caddy's HTTP listener returned **308** to HTTPS, which followed to **200**; the web container's
  direct HTTP listener returned **200**.
- Owner login over HTTPS resulted in `__Secure-workshop-pos.session_token`: `Secure`, `HttpOnly`,
  `SameSite=Lax`, `Path=/`. `document.cookie` was empty, and `/api/v1/me` returned **200** with
  `isOwner: true` and both seeded outlets.
- Manual checks used Playwright 1.65.2 with Chromium 159.0.8154.6:
  - real keyboard `Tab` / `Enter` / `Escape` events;
  - Chromium accessibility tree via CDP `Accessibility.getFullAXTree` for accessible names;
  - viewports **1440×900** and **390×844**;
  - light theme and dark theme, the latter toggled through the visible theme button;
  - 200% reflow probe at **640×450 CSS px** (equivalent viewport to 200% zoom of 1280×900).
- No test threshold, Lighthouse rule, or lint rule was suppressed or weakened.

## 2. Lighthouse accessibility (QA-observed)

Lighthouse was run by QA on the WP7 production build, in **light mode only**. It was not
re-run after the CSS-only dashboard reflow fix. Threshold: accessibility score **≥ 0.90**.

| Page | Score | Residual |
|---|---:|---|
| `/login` | 1.00 | — |
| `/dashboard` | 0.98 | `heading-order` |
| `/transactions` | 1.00 | — |
| `/transactions/<seeded detail>` | 1.00 | — |
| `/purchasing/purchase-orders` | 1.00 | — |
| `/purchasing/payables` | 1.00 | — |
| `/reports` | 0.98 | `heading-order` |
| `/settings/outlets` | 1.00 | — |

All eight URLs met the threshold. The two `heading-order` findings are Lighthouse
**best-practice** residuals; they were not suppressed and the threshold was not changed. They
remain listed in §7 rather than being reported as clean.

## 3. Manual checks

| ID | Check | Result | Observed evidence |
|---|---|---|---|
| M1 | HTTPS health and Owner session | **PASS** | Health 200 over Caddy HTTPS; HTTP listener 308→200; Owner cookie `Secure` + `HttpOnly` + `SameSite=Lax`; `/api/v1/me` 200 |
| M2 | Login keyboard order + visible focus | **PASS** | `Email` → `Kata sandi` → `Tampilkan sandi` → `Masuk`; all four stops had `:focus-visible` with a 2 px outline/ring; no trap |
| M3 | Core-page keyboard order + skip link | **PASS** | Dashboard first `Tab` focused `Lewati ke konten utama` (190×36 at 16,16); `Enter` set `#main-content`, focused `MAIN#main-content`; then outlet select, switch button, and navigation links. All eight sampled stops had visible focus |
| M4 | Landmarks and main content | **PASS** | Every back-office page: one `main#main-content`, one `h1`, and at least two `nav` landmarks (settings/outlets has three). Login: one `main`, one `h1`; no navigation landmark or skip link is expected there |
| M5 | Accessible names / unlabeled controls | **PASS** | Chromium AX tree found **0 unlabeled** interactive nodes on every audited page at both widths, in both themes. Counts (1440 / 390): login 4/4, dashboard 29/10, transactions 54/35, detail 27/8, purchase orders 37/18, payables 56/37, reports 28/9, settings/outlets 30/11, report detail 34/15 |
| M6 | Table semantics | **PASS** | Transactions: caption + 9 `th`, all 9 `scope="col"`. Detail: 6/6 and 5/5. Purchase orders 7/7; payables 10/10; settings/outlets 5/5; daily-sales report 11/11. Captions present on each data table. The `/reports` landing page has no table; report tables were checked on `/reports/daily-sales` |
| M7 | Dialog semantics and keyboard | **PASS** | Native `<dialog>`: AX role `dialog`, accessible name **“Outlet baru”**, modal `true`, `aria-labelledby`/`aria-describedby` set. Focus started inside (close button); 9 controls, 0 unlabeled. `Escape` closed it and returned focus to the **“Outlet baru”** trigger |
| M8 | Invalid-login announcement | **PASS** | `POST /api/auth/sign-in/email` returned 401. Rendered `role="alert"` text: **“Email atau kata sandi tidak valid.”** Both fields had `aria-invalid="true"` and `aria-describedby="login-error"`. Focus stayed on `BODY`; the live alert is the announcement mechanism |
| M9 | 1440×900 page overflow | **PASS** | All 9 audited pages (including report detail and transaction detail): `scrollWidth = clientWidth = 1440`; no page-level horizontal scroll |
| M10 | 390×844 page overflow and controls | **PASS** (after fix) | All 9 pages: `scrollWidth = clientWidth = 390`. Tables scroll inside a keyboard-focusable `role="region"` labelled **“Tabel yang dapat digulir”**: transactions content 1122 px inside 356 px; `ArrowRight` moved `scrollLeft` from 0 to 80. This is internal 2-D table scrolling, not page overflow |
| M11 | Dark mode structure/labels/overflow | **PASS** (contrast **OPEN**) | Theme toggle set `dark` and persisted. All 9 pages at 1440 and 390: 0 page overflow, 0 unlabeled controls, same landmarks/table headers. **Automated contrast was light-mode only**; dark contrast was not measured |
| M12 | 200% zoom/reflow | **PASS** | At 640×450 CSS px (200% of 1280×900): transactions list 640/640, table scrolls internally; new-transaction form 640/640 and the **“Cari”** control was 85×40 and fully in view. No page overflow or clipped critical control |

### Keyboard order observed

| Surface | Order |
|---|---|
| `/login` | Email → Password → Show password → Submit |
| `/dashboard` | Skip link → Outlet select → Switch outlet → Dashboard → Transactions → Customers → Inventory → Sales report links |

## 4. Responsive reflow finding and fix

The first 390×844 pass found a real **16 px page-level horizontal overflow** on `/dashboard`:
document `scrollWidth` **406** vs `clientWidth` **390**. The two dashboard cards measured 390 px
wide starting at `x=16`, extending to `x=406`. The cause was the grid children's default
`min-width: auto`; their min-content width exceeded the 358 px content area.

Minimal fix, no behaviour or design-token change:

- `apps/web/src/app/(backoffice)/dashboard/page.tsx`
  - activity card: `className="min-w-0 lg:col-span-2"`
  - outlet-detail card: `className="min-w-0"`

Re-verified on the rebuilt production web image:

| Surface | Before | After |
|---|---|---|
| Dashboard 390, light | `406 / 390`, cards 390 px | `390 / 390`, cards 358 px |
| Dashboard 390, dark | `406 / 390`, cards 390 px | `390 / 390`, cards 358 px |
| Dashboard 1440, light/dark | no overflow | unchanged layout: 717 px + 347 px cards |

`eslint` and `prettier --check` passed on the changed file after the final edit. The complete
manual audit was then re-run against the rebuilt image; §3 reports the post-fix state.

## 5. Open items and observations

These are **not** reported as passed:

| Item | Status | Note |
|---|---|---|
| Dark-mode colour contrast | **OPEN** | Lighthouse contrast evidence is light-mode only. Structural/label/overflow checks passed in dark mode |
| Screen-reader walkthrough | **OPEN** | No NVDA/JAWS/TalkBack/VoiceOver session was run. AX-tree names were inspected, but that is not a screen-reader usability test |
| 320 CSS px / 400% reflow | **OPEN** | The requested 200% probe passed; 400% and 320 px were not run |
| Lighthouse `heading-order` residuals | **OPEN / accepted residual** | `/dashboard` and `/reports` scored 0.98; rule is best-practice, not suppressed, threshold unchanged |
| 44×44 touch-target guidance | **OPEN observation** | Mobile transaction invoice links measured 17 px high; they remain keyboard reachable in the table scroll region. WCAG 2.1 AA does not include the 2.5.8 target-size rule (WCAG 2.2) |
| Android app accessibility | **OUT OF SCOPE** | This audit covers the web back office only |

## 6. Explicit limitations

- Dark-mode contrast was not measured by Lighthouse and was not measured with a contrast
  analyser in this audit. Do not read “dark mode PASS” as a contrast pass.
- Automated AX-tree labels and keyboard events are strong evidence for names and focus, but they
  do not replace a screen-reader session.
- The 200% check used the equivalent CSS viewport (640×450 for a 1280×900 window). It did not use
  browser chrome zoom controls.
- No manual audit can prove full WCAG 2.1 AA conformance. Table scroll regions, drag-free
  interactions, and all report subpages beyond `/reports/daily-sales` were not exhaustively
  enumerated.

## 7. Conclusion

**Lighthouse threshold met:** 8/8 URLs scored ≥ 0.90, with no rule suppression. Manual keyboard,
name, landmark, table, dialog, error-announcement, 1440/390 overflow, dark structural, and 200%
reflow checks passed in the tested scope after the dashboard reflow fix.

**No WCAG 2.1 AA blocker was observed in the tested scope.** The residual `heading-order`
findings and the open coverage items in §5 remain visible and must not be described as clean.
