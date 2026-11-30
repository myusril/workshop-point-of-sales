# Cross-platform POS redesign — current-state audit and competitor teardown

**Date:** 2026-11-30
**Status:** Design research for founder approval. No production code, dependency, schema, API, or CI change was made.
**Decision informed:** whether the mobile app should move from its current form/card stack to a sale-first **Meja** shell, and which patterns from mature POS products transfer to an Indonesian workshop counter.
**Companion documents:** `docs/ui/cross-platform-redesign.md` (direction and screen specs), `docs/adr/0003-mobile-component-framework.md` (component/icon decision), `docs/ui/prototype/` (static screens).

## Evidence labels

| Label | Meaning |
|---|---|
| **[OBS]** | Directly observed in the current source, current design documents, or a public source. |
| **[INT]** | Interpretation or design judgement drawn from observations. |
| **[UNV]** | Unverified hypothesis. Needs a user session, device capture, or implementation spike. |
| **[SRC]** | Public vendor documentation or help-center screenshot. Assets were viewed for research only; none are copied into the repository. |

No user interviews, usability sessions, or satisfaction scores were run. This is a **heuristic/design review**, not a usability study. The sample limit is stated again in §9.

---

## 1. Decision and scope

The founder asked for a visual and flow upgrade that follows mature POS products without looking AI-generated, with one visual language across the web back-office and the Android app, and layouts that are explicitly good on phones, tablets, and the web from 320 to 1440 px.

This research answers three questions:

1. What does the current product actually do on each surface, and where does the cashier lose time or confidence?
2. Which documented patterns from Square, Loyverse, Toast, and Shopify POS fit a workshop that sells mixed parts + labor, works offline, and prints 58 mm receipts?
3. What would make the proposed direction wrong, so the founder can approve or reject it on evidence rather than taste?

**Out of scope:** production implementation, dependencies, schema/API changes, TalkBack sign-off, 80 mm printing, real customer data, and a full usability study.

---

## 2. Operating context

| Constraint | Evidence | Design consequence |
|---|---|---|
| Android-first, shared counter device | `apps/mobile` Expo app; `docs/STATUS.md` §7.20/§7.23 record launch/login/tabs and offline sale verification on an Infinix X6882. | Phone layout is one-handed, large targets, bottom actions, fast user switching. |
| Phones 320–430 dp, tablets 600–1024 dp | Founder brief; Android density classes. | Phone and tablet are separate layouts, not one scaled layout. |
| Web back-office 320–1440 px | `apps/web` shell; prior Chromium evidence in `docs/STATUS.md` §7.18/§7.19. | Sidebar at desktop, off-canvas below 1024, stacked records below 768. |
| Intermittent network | `SyncProvider`, outbox, conflict inbox; `docs/ui/DESIGN.md` §7.5. | Offline is persistent state, not a toast. Money is locally committed; stock is server-authoritative. |
| Mixed parts + labor in one sale | `SaleProvider`, `pricing`, `order_lines`; PRD §AC3. | The ticket, not the catalog, is the source of truth. Both line types must coexist without separate carts. |
| Plate-first vehicle lookup | `normalizePlate`, vehicle routes; DESIGN §3.4. | Monospace plate treatment, plate visible in list rows, search accepts separators. |
| Integer rupiah, split payments, change | `packages/core` money; payment screen; DESIGN §3.3/§7.4. | Tabular figures, right alignment, one large amount, change visible before commit. |
| 58 mm receipt piloted; 80 mm out of scope | `docs/STATUS.md` §7.37; brief excludes 80 mm. | Receipt preview is 32 columns, paper-white, horizontally scrollable. No 80 mm claim. |
| Bahasa Indonesia UI; English docs/code | `AGENTS.md`. | Copy is product copy, not library defaults. No English placeholder strings. |
| Shared-device shifts | PIN lock, idle lock, outlet switch rules. | The lock screen and outlet state must be reachable without hunting. |

---

## 3. Current-state audit

### 3.1 Method and limits

- Mobile: read `apps/mobile/app/**`, `src/components/**`, `src/theme/**`, `src/providers/**`, and the mobile Jest/RNTL surface. **No new device capture was taken in this session**; prior real-device evidence is quoted from `docs/STATUS.md` and is not re-run.
- Web: read `apps/web/app/**`, `components/back-office/**`, `components/orders/**`, `app/globals.css`, and the navigation/role logic. **No new live browser capture of the current product was taken**; prior Chromium evidence is quoted from `docs/STATUS.md`.
- Design system: read `docs/ui/DESIGN.md`, `docs/ui/state-matrix.md`, `docs/ui/tokens.json`, and `packages/design-tokens`.
- The audit therefore separates **source-verified structure** from **rendered-device evidence**. Any visual claim that depends on a new render is marked `[UNV]`.

### 3.2 Mobile inventory

| Surface | Current composition [OBS] | Interpretation [INT] | Evidence |
|---|---|---|---|
| Shell / tabs | Four task tabs: Jual, Pesanan, Stok, Lainnya; 64 dp bar + safe area; active accent + 3 px top rail; role-aware (Mechanic has no Jual). Pushed screens hide the tab bar. | Task names are good. A Mechanic has no dead tab. The shell is not the problem; the sale surface is. | `apps/mobile/app/(tabs)/_layout.tsx` |
| Header | 56 dp white header: outlet name, role/user, sync chip. Sync chip is icon + text; conflicts use danger tone. | Outlet and sync are visible on every root screen. Good. The chip is a 48 dp pressable whose visible badge is roughly 26 px; it is easy to miss under time pressure. | `src/components/chrome.tsx` |
| Jual / sale | One vertical scroll: customer/vehicle chips, search, `Spare part \| Jasa` segmented control, product rows, then cart lines, then a totals card. Fixed 56 dp bottom bar with total and “Bayar”. | **The ticket is below the catalog.** With more than a few products, the cashier cannot see what is in the sale while choosing the next item. The fixed bar shows a total but not the last item or line count. This is the primary “hunting” problem. | `app/(tabs)/index.tsx` |
| Product rows | Each result is a bordered pressable (1 px `border.strong`, 6 px radius, surface fill), 56 dp minimum (`size.rowMobile`), name + code/stock + price + “+”. | Every row is a box; the list reads as card soup rather than a shelf. The `border.strong` token is specified for inputs/control boundaries, not repeated cards. | `index.tsx`; `docs/ui/DESIGN.md` §4.4 |
| Cart lines | Each line is a `Card` (1 px `border.strong`, 6 px radius, 16 px padding, 8 px gap): category label, name, line total, stepper, unit price, “Hapus”. | The line content is right, but the container is heavy. Three lines produce three bordered boxes plus a totals card. The ticket loses its “one document” reading. | `src/components/ui.tsx` `Card`; `index.tsx` |
| Empty cart | “Keranjang masih kosong” plus two buttons: “Tambah spare part” and “Tambah jasa”. Both only switch the add-filter segment; they do not add anything. | **Label/affordance mismatch.** A cashier taps “Tambah spare part” expecting an add action and gets a filter change. This is a concrete usability defect, not a stylistic one. | `index.tsx`: `onPress={() => setSegment("PRODUCT")}` |
| Loading / empty / error | `LoadingState`, `EmptyState`, `ErrorState` exist; catalog errors are explicit; totals show `—` on pricing error, never `Rp 0`. | State honesty is good and should be preserved. The visual treatment is generic (centered text), but it is not the main problem. | `src/components/forms.tsx`; `index.tsx` |
| Offline | Persistent banner under the header; sync chip shows count; provisional stock labelled “Stok sementara” with cache time; disabled rows for zero stock. | The state model is strong. The visuals use the same card/border language, so offline does not change the hierarchy enough. | `index.tsx`; `chrome.tsx` |
| Payment | Header + total; “Sisa tagihan”; method rows (Tunai, Transfer bank, QRIS) at 56 dp with hints; cash panel with 28 px typed amount and change; quick amounts; 4×3 keypad at 56 dp; fixed action bar with Batal + “Bayar Rp …”. | The amount hierarchy is correct. Three 56 dp method rows plus the keypad make the screen tall; at 360 dp the bottom keypad row and/or notice can fall under the action bar. The primary label can wrap at 360. | `app/jual/bayar.tsx` |
| Receipt | Paper-white 32/48-column preview; print, share, PDF; print failure sheet; offline stamp; reprint/void stamps; server status check before output. | This is the strongest screen in the app: it represents a physical object, not a dashboard. Keep the paper treatment. | `app/jual/struk/[clientKey].tsx`; `src/printing/**` |
| Orders | Local queue first, then cached server orders; each row is a `Card` with badge; conflict opens a blocking decision screen. | The queue/server split is honest. Cards again flatten hierarchy; the status rail described in DESIGN §1.5 is not implemented. | `app/(tabs)/pesanan.tsx`; `app/konflik/[clientKey].tsx` |
| Stock | Search + `Semua \| Menipis`; rows are cards; adjust action explains that adjustments happen in the web back-office. | Read-only mobile stock is correct. The “adjust” action can look like a dead end because it only opens an alert. | `app/(tabs)/stok.tsx` |
| Lainnya | Outlet switcher, sync/queue, shift/lock, printer status, sign-out. Native `Alert` for outlet switch/sign-out. | Information architecture is sensible. Native alerts break the visual language and are hard to style for long outlet names. | `app/(tabs)/lainnya.tsx` |
| Login / lock | Online login form; 6-digit PIN lock with large keypad; “Ganti pengguna”. | Fast shift change is designed. The login screen is plain but honest; no marketing hero. | `app/masuk.tsx`; `app/kunci.tsx` |
| Tablet | Same bottom tabs and single-column layout at all widths. No rail, no two-pane sale. | **Tablet is currently a stretched phone.** DESIGN §7.8 specifies a rail/two-pane but the implementation does not have it. This is the largest responsive gap. | `_layout.tsx`; no width breakpoint in `index.tsx` |

### 3.3 Web inventory

| Surface | Current composition [OBS] | Interpretation [INT] | Evidence |
|---|---|---|---|
| Shell | 264 px sidebar (72 px collapsed rail), 280 px off-canvas drawer below 1024, 56 px top bar, skip link, `#konten-utama` focus target; nav filtered by role. | The shell is solid and accessible. It is denser than mobile, as intended. | `components/back-office/back-office-shell.tsx`; `app/globals.css` |
| Outlet context | Active outlet in the sidebar footer; switch is a server round-trip with pending/error copy. On phone/tablet widths the sidebar is hidden, so outlet context is not visible in the top bar. | **Outlet scoping is the trust boundary; it should remain visible when the sidebar is off-canvas.** Add an outlet chip to the top bar below 1024. | shell source; prototype web screens |
| Orders list | Page header + “Transaksi baru”; filter form; TanStack table with `<caption>`, `aria-sort`, 44 px rows, internal horizontal scroll container; status chip; pagination. | Table semantics and keyboard behavior are good. At 320–767 the table relies on internal horizontal scroll; it does not clip the page, but it makes the cashier pan sideways to read status and total. | `app/(back-office)/orders/page.tsx`; `components/back-office/data-table.tsx` |
| Order detail | Header with print/void; line table; payments; customer/vehicle aside; status. | Content is complete. Layout is a single column at all widths; on a 1440 screen the aside could be a right rail. | `app/(back-office)/orders/[id]/page.tsx` |
| Counter sale | `/orders/new` form composes the shell; line table; summary; payment. | Same density as the back-office, not the mobile counter. Fine for the web; do not make web the offline sale surface. | `app/(back-office)/orders/new/page.tsx` |
| Reports | Period filter, summary, tables, CSV export. | Functional and recomputed. The current visual is table-led; a small chart is useful only if it is directly labelled. | `app/(back-office)/reports/page.tsx` |
| Inventory / catalog / customers / vehicles | Dense tables, filter forms, drawers, state blocks. | Consistent. The same table-to-stacked-row problem applies below 768. | back-office routes |
| Login | Branded card, form, error/notice handling. | Consistent with the shell tokens; no hero. | `app/(auth-pages)/login/login-form.tsx` |

### 3.4 Where the two products diverge

| Concern | Mobile [OBS] | Web [OBS] | Assessment [INT] |
|---|---|---|---|
| Navigation | Four bottom tabs; pushed screens; no drawer. | Persistent sidebar; off-canvas drawer below 1024. | Intentional and correct. Do not put the web sidebar on the phone. |
| Record shape | Bordered cards, 16 px padding, 8 px gaps. | Ruled tables, 44 px rows, 12 px cells. | Same tokens, different density — but mobile copied the “card” container instead of the “ruled record” idea. This is the main visual divergence. |
| Status | Badge + lifecycle tone; no rail. | Status chip + rail? The design system specifies a rail; the web tables mostly use chips. | The signature status rail is specified but inconsistently implemented on both surfaces. |
| Type | `title.sm` 18 for screen headers; `numeric.lg` 20 for totals; `display` 30 on login. | 24 px page titles; 13 px table. | Close, but the mobile sale screen has no single strong number until the bottom bar. |
| Color | Teal accent + semantic status fills; many bordered boxes. | Teal accent + semantic chips; more neutral surfaces. | The accent budget is respected; the border budget is not. |
| Empty/error | Explicit states with retry; native alerts for destructive actions. | State blocks and toasts; inline notices. | Mobile’s native alerts are the weakest consistency point. |

### 3.5 Heuristic findings

Severity: 3 = blocks the task or hides money/stock truth; 2 = adds hunting or errors; 1 = polish.

| # | Heuristic | Finding [OBS] | Interpretation [INT] | Severity |
|---|---|---|---|---|
| H1 | Visibility of system status | Sync chip and offline banner are present; conflicts have a red tone; the queue is a separate screen. | Good model. The chip is a 48 dp pressable with a roughly 26 px visible badge; the conflict state is not visible in the sale surface except via the chip. | 2 |
| H2 | Match to the real world | Tabs are task-named; the ticket is called “Keranjang”; payment methods are shop language. | Strong. Keep the vocabulary. | — |
| H3 | User control and freedom | Single-line remove has a 5 s undo; clearing asks for confirmation; payment back asks before discarding. | Good. The cart has no persistent “open ticket” affordance while browsing the catalog. | 2 |
| H4 | Consistency and standards | Same tokens, labels, and money formatting; `Card` uses `border.strong` on mobile; web cards use `border.default`. | Mobile cards are heavier than the design system allows; native `Alert` breaks the component language. | 2 |
| H5 | Error prevention | Payment blocks jasa without a vehicle; non-cash cannot exceed the balance; discount cap is enforced; conflicts require a reason. | Strong domain rules. Keep every one. | — |
| H6 | Recognition rather than recall | Product rows show code, stock, and price; cart shows unit price and line total. | Good. The cart being below the catalog forces recall of what was added. | 3 |
| H7 | Flexibility and efficiency | Search, segment filter, quick cash amounts, keypad `000`, reprint, queue retry. | Good tools. The lack of category browsing and a persistent ticket slows high-volume entry. | 2 |
| H8 | Aesthetic and minimalist design | Every product row and cart line is a bordered box; the totals card repeats the same container. | The screen reads as a stack of forms, not a counter tool. The problem is not cards as a class; it is every row being a card with no hierarchy. The revised direction keeps product tiles and one cart panel, and removes nested cards. | 2 |
| H9 | Error recovery | `—` for unknown money; explicit retry; offline copy says what is saved; conflict decision is blocking. | Strong. Keep the honesty. | — |
| H10 | Help and documentation | Inline copy explains offline, provisional stock, printer failure, and discount caps. | Good. Some native alerts are terse and do not name the next step. | 1 |

### 3.6 What must be preserved

These are not redesign variables; they are the product’s trust surface:

1. Offline-first sale commit; sync is afterward; paid-but-unsynced sales are never deleted by a 401.
2. Server-authoritative stock inside the order transaction; conflicts are explicit and never silently resolved.
3. Integer rupiah; cash overpayment becomes change; payment rows carry applied money; whole-order void refunds `amount` per row.
4. Outlet scoping; outlet switch is blocked while that outlet has pending sales; foreign-outlet queue is preserved.
5. Idempotency key on every client transaction; replay returns the original result.
6. Append-only stock ledger and audit log; Owner-only settings/audit.
7. 58 mm receipt fidelity; paper-white preview; local copy stamp; print failure fallback that works offline.
8. RBAC server-side, deny-by-default; hidden UI is cosmetic, not the rule.

---

## 4. Competitor teardown

### 4.1 Method

- Public help-center articles and official product documentation were read on **2026-11-30**.
- Two public help-center screenshots (Loyverse sales drawer, Toast order screen) were viewed to calibrate density and layout. They are **not** copied, traced, or shipped.
- Square and Shopify observations are from their public help text; no screenshot was used as a layout source. Visual claims about those two are limited to what the text documents.
- No competitor logo, illustration, screenshot, copy string, or proprietary asset enters the repository.

### 4.2 Square Point of Sale

| Dimension | Observation [SRC] | Transferable? |
|---|---|---|
| Navigation | Modes (standard/retail/services/restaurants); “Checkout” is the sale surface; “More” holds settings; item grid pages and category tiles. | Partly. The task-first sale surface transfers; the mode system does not. |
| Sale surface | Item grid with tiles, category tiles, search by name/UPC/SKU, barcode scan, quantity bar to preselect quantity. | Yes: grid/list of sellable items, search, categories, quantity-first entry. |
| Cart / total | Cart is persistent; tapping an item adds it; tapping a cart item opens details for variations/modifiers/quantity/price; identical items consolidate by default; save cart as an open ticket. | Yes: persistent cart and tap-to-edit. No: modifiers/variations and saved carts are not current product behavior. |
| Payment / receipt | Checkout → Charge; payment types are configurable; offline payments keep card + cash with a banner and a countdown; offline payments are “pending” and upload automatically. | Partly. Offline banner + pending status transfer. Card-present offline authorization does **not** transfer; this product records payment methods, it does not process cards. |
| Density / visual | Text describes a tile grid; public screenshots were not used. | The grid is a valid pattern for a parts shelf; do not copy Square’s brand or tile styling. |
| Workshop fit | Strong for fast item entry and a persistent cart. | Adopt the **persistent ticket + item shelf + payment as a first-class step**, not the retail mode system. |

Sources: [Build your customer’s cart](https://squareup.com/help/us/en/article/8238-build-your-customer-s-cart-in-the-square-retail-pos-app) [SRC]; [Set up item grid](https://squareup.com/help/us/en/article/8334-set-up-item-grid) [SRC]; [Process offline payments](https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode) [SRC].

### 4.3 Loyverse POS

| Dimension | Observation [SRC] | Transferable? |
|---|---|---|
| Navigation | A left drawer with Sales, Receipts, Shift, Items, Settings; the sale screen is the default. Public screenshot shows a green header, store/user, and a photo tile grid. | Partly. Task rail/drawer transfers; the photo grid does not (workshop parts have no reliable photos). |
| Sale surface | Tap an item icon to add to the current ticket; category dropdown; search by name/SKU; page tabs; +/− quantity; swipe to delete; “⋮ → Clear ticket”. | Yes: tap-to-add, category filter, search, large ticket. No: swipe-only delete (needs a visible action), photo-heavy tiles. |
| Cart / total | Persistent ticket alongside/below items; “Charge” bottom-right; cash suggestions and “Cash received”; summary shows total and change. | Yes: persistent ticket, charge in the thumb zone, cash suggestions, change summary. |
| Payment / receipt | Cash/card dialog; email receipt; “New sale” returns to selling. | Yes: “New sale” as the post-receipt action. |
| Offline | Sales and shifts work offline; receipts marked “Unsynced”; logout blocked while unsynced; refunds disabled offline; stock levels not shown offline; customer edits disabled offline. | Partly. The unsynced marker and logout guard transfer. This product shows provisional stock instead of hiding it, which is better for a workshop; keep the explicit “sementara” label. |
| Density / visual | Photo tiles on a green brand; white drawer; large touch targets; high-contrast icons and text. | The calm density and large targets transfer; the photo grid and green brand do not. |

Sources: [How to make sales](https://help.loyverse.com/help/make-sales) [SRC]; [Offline use of Loyverse POS](https://help.loyverse.com/help/offline-work-of-pos) [SRC]; public help-center screenshot viewed 2026-11-30 [SRC].

### 4.4 Toast POS

| Dimension | Observation [SRC] | Transferable? |
|---|---|---|
| Navigation | Order screen with menu/group/item hierarchy; Quick Order and Table Order; Toast Go handheld; overflow menu for less-used actions. | Partly. The two-pane check + menu transfers; restaurant table/coursing does not. |
| Sale surface | Search above menu items; “Open Item”; item tiles in menu/group grids; check details on the left; handheld collapses the header as items are added, keeps Print/Pay in view. | Yes: two-pane, persistent check, search, sticky Pay. No: menu courses, tables, seat ordering, kitchen firing. |
| Cart / total | Check details pane lists items, quantities, prices, totals; Send/Stay/Hold; split; discount; service charge; Pay at the bottom. | Yes: check as a document, totals at the bottom, one primary Pay. No: kitchen/firing semantics. |
| Payment / receipt | Payment screen with check details on the left and payment options on the right; split evenly; tip; receipt selection (No receipt first, then Print/Text/Email); Thank You + New order. | Yes: payment as a dedicated screen with the check visible; receipt choice; “New order”. No: tips, gift cards, loyalty, card processing. |
| Offline | Yellow Offline Mode banner after ~40 s; orders and card payments continue; pending status on receipts; reports exclude offline data until sync; shift review unavailable. | Yes: persistent yellow banner + pending labels + “do not sign out” guidance. No: card authorization semantics. |
| Density / visual | Public screenshot shows a gray canvas, white check card, blue Pay button, color-coded menu/category tiles, dense 4-column item grid. | The **two-pane density** and sticky Pay transfer. The color-coded category blocks are decorative for a workshop and would fight the single teal accent; do not copy. |

Sources: [Manage orders](https://support.toasttab.com/en/article/New-POS-Experience-Ordering-Screens) [SRC]; [Manage payments](https://support.toasttab.com/en/article/New-POS-Managing-Payments) [SRC]; [Use Toast in offline mode](https://support.toasttab.com/en/article/Using-Toast-in-Offline-Mode) [SRC]; public help-center screenshot viewed 2026-11-30 [SRC].

### 4.5 Shopify POS

| Dimension | Observation [SRC] | Transferable? |
|---|---|---|
| Navigation | Smart grid of tiles (products, custom sale, discount, custom fee); product search; cart; orders; receipt reprint. | Partly. Smart grid and search transfer; custom tiles and retail variants do not. |
| Sale surface | Tap product → variant → cart; custom sale item; custom fee; cart/line discounts; tax removal; cart editing; send cart by email. | Partly. Product search, custom line, and cart editing transfer. Variants/custom fees are not current product behavior. |
| Cart / total | Cart is the central surface; discount updates the total; regular price shown under the discounted price; one custom fee max. | Yes: cart central, discount transparency. No: custom fee model. |
| Payment / receipt | Checkout; receipt selection (print/email/text); reprint from order; gift receipt. | Yes: receipt actions from the order. No: gift receipts. |
| Offline | Offline checkout for cash/manual methods; card offline requires activation; orders/inventory sync on reconnect; unsynced orders use register-prefix numbers; do not sign out or power off. | Yes: explicit offline checkout, sync-on-reconnect, local reference numbers. No: card offline processing. |
| Density / visual | Text describes a tile/smart-grid interface; no screenshot used. | The tile grid is a valid pattern; do not copy Shopify’s brand or commerce-specific tiles. |

Sources: [Quick reference — processing a sale](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/process-sales-transaction) [SRC]; [Offline checkout](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/selling-offline/offline-checkout) [SRC]; [Offline features](https://help.shopify.com/en/manual/sell-in-person/shopify-pos/selling-offline/offline-features) [SRC].

### 4.5a Founder review addendum — 2026-11-30

**Observation.** After reviewing the first static prototype, the founder rejected the ruled-shelf sale as **too flat** and specified the layout: on tablet, product/service cards on the left and the cart on the right; on phone, product/service cards first, then a button that opens the cart in a bottom sheet or equivalent.

**Interpretation.** The first prototype over-corrected against card soup: it removed the product tile, which is the main tap target, and put the cart in a small dock. The competitor evidence already pointed to a product grid and a persistent check/cart; the founder’s feedback aligns with Square’s item grid, Loyverse’s tiles, Toast’s two-pane check, and Shopify’s smart grid. The revised direction keeps cards **only** for product/service tiles and the cart panel, and removes nested cards. This is a direct founder input, not a fabricated user study.

**Founder decision after v2 (v4).** Five tabs: **Beranda, Pesanan, Jual (center), Stok, Lainnya**. **Beranda** is the dashboard and holds the menus that do not fit (Pelanggan, Kendaraan, Laporan, Log audit, Pengguna, Outlet, Pengaturan, Printer & sinkron). The tablet rail carries all menus. Cart bar/sheet on phone, cart panel at ≥768, sidebar 248 px. The prototype renders this shell; the v2 prose below describes the sale surface.

**Founder feedback v5 (flat).** The 5-tab shell and card/cart layout were structurally right, but the founder still read the UI as a default mobile/web app. The diagnosis: near-white canvas (`#F4F5F2`), white sheets, 1 px gray borders, ~6% shadows, 13–14 px Inter, and teal confined to small buttons. The layout was high-fidelity; the visual identity was not.

**v6 transaction identity (2026-11-30).** Payment now carries the job strip and a dark amount hero; receipt carries a dark summary band above the paper; web Transaksi gets an operational strip and dark table header. This completes the visual language across the flow without changing any business rule.

**v5 response — Counter frame (proposal, pending founder approval).** A deep petrol frame (`#0B3B37`) on the phone header, tablet rail, and web sidebar; a darker paper canvas (`#EDEFE9`); a job strip with a mono plate block; a dark phone cart bar and dark cart-total block; two-layer shadows on product tiles; product name 14/18, price 15/20, cart total 22/28, web page title 28/36; the Beranda hero summary cell is the dark frame. This is a visual layer only: the 5-tab/Beranda shell, card/cart layout, flows, money/stock/offline rules, and receipt are unchanged. The pre-v5 light frame remains available with the prototype’s `Frame → Terang` toggle; the dark frame is not locked in until the founder approves it.

**What changed in v2.** Jual is a 2-column product grid on phone; a cart bar (68 dp) opens a bottom sheet (max 82%) with editable lines and totals; at ≥768 dp the sale is left product cards / right cart panel (340 dp) with editable lines and Pay. The ruled shelf and ticket dock are removed. The flat look is replaced by functional elevation: product tiles use `elevation.1`, the cart panel uses `elevation.2`, the sheet uses `elevation.3`, and section headers remain text. Details: `docs/ui/cross-platform-redesign.md` §1–§3, §5.1–§5.2.

### 4.6 Cross-competitor patterns

| Pattern | Square | Loyverse | Toast | Shopify | Fit for this workshop |
|---|---|---|---|---|---|
| Persistent cart/check while browsing | Yes | Yes | Yes | Yes | **Adopt.** It is the largest gap in the current mobile sale. |
| Item grid or dense item list | Grid | Photo grid | Grid | Smart grid | **Adopt as a product tile grid**; no photos required. |
| Search + categories | Yes | Yes | Yes | Yes | **Adopt**; keep the existing search and add a category rail. |
| One primary pay action in the thumb zone | Yes | Yes | Yes | Yes | **Adopt**; keep 56 dp. |
| Payment as a dedicated step with the total visible | Yes | Yes | Yes | Yes | **Adopt.** |
| Receipt choice after payment | Yes | Yes | Yes | Yes | **Adapt** to print/share/PDF; keep the paper preview. |
| Offline banner + pending labels | Yes | Yes | Yes | Yes | **Adopt**, already partly present. |
| Server-authoritative stock with conflict decision | Not applicable | Partial (hides stock) | Not applicable | Partial | **Keep the current explicit conflict model**; it is stronger than hiding stock. |
| Two-pane tablet | `[INT]` | `[INT]` | Yes (documented) | `[INT]` | **Adopt** for ≥768 dp; only Toast documents a two-pane check+menu in this teardown, so the other cells are inference, not a source claim. |
| Color-coded category tiles | Some | No | Yes | Some | **Reject** for this product: decorative color competes with status and the single accent. |
| Restaurant courses/tables/seats | No | No | Yes | No | **Reject**: not a workshop domain. |
| Photo tiles / stock photography | Some | Yes | Some | Some | **Reject**: no reliable part photos; stock images would look generic and cost bandwidth. |
| Loyalty/gift cards/tips | Yes | Yes | Yes | Yes | **Reject**: not in the PRD; would add scope. |

### 4.7 What the competitors confirm

The mature products converge on four things that are missing or weak in the current mobile sale:

1. **The ticket is always visible.** The catalog never displaces the sale.
2. **The next action is one large control.** Pay/Charge is in the thumb zone and does not compete with filters.
3. **Status is persistent and textual.** Offline, pending, and conflict are states with words, not one-off toasts.
4. **The tablet is a different layout.** Two panes, not a stretched phone.

They do **not** justify copying their colors, photography, tile decoration, loyalty features, or restaurant semantics.

---

## 5. Synthesis — design requirements

| # | Requirement | Source |
|---|---|---|
| R1 | The product/service grid is the primary tap target; the cart must be visible on tablet or one tap away on phone; the total is pinned, and Pay is pinned on tablet and one tap away on phone. | H6, H8; Square/Loyverse/Toast/Shopify |
| R2 | Replace the every-row card stack with product/service tiles and **one** cart panel; no nested cards. | H8; founder review 2026-11-30 |
| R3 | One number owns the screen: the amount the cashier must act on (total due, cash received, change). Everything else is quiet. | DESIGN P2; Toast/Square payment screens |
| R4 | Payment methods must fit above the keypad at 360 dp; the keypad must not require scrolling to reach `0`/backspace. | Current payment audit; 360 dp target |
| R5 | Tablet ≥768 dp uses a rail + product/service cards left + cart panel right; 600–767 dp uses a rail + product grid + cart bar/sheet. | Founders’ responsive brief; Toast two-pane documented; Square/Shopify/Loyverse tablet layouts inferred |
| R6 | Web ≥1024 uses the sidebar; 768–1023 uses the off-canvas drawer; <768 turns tables into stacked label/value records, not horizontal clipping. | Current web shell; H6/H8 |
| R7 | Status is a 3 px rail + text label on order/queue rows; color is never the only signal. | DESIGN §1.5; current implementation gap |
| R8 | Every state is designed: loading, empty, no-results, error, offline, syncing, conflict, permission-denied, disabled, long content, receipt failure. | `state-matrix.md`; design-quality skill |
| R9 | The visual language must be specific to a workshop counter: product/service card grid, one cart panel/sheet, plate/document mono, tabular money, one teal accent, no decorative gradients/illustrations. | Founder anti-AI direction; frontend-design skill |
| R10 | Preserve every business rule (offline commit, outlet scope, integer money, server stock, conflict, printer). The redesign changes hierarchy, not domain behavior. | `AGENTS.md`; PRD |

---

## 6. Options considered

| Option | What it is | Why not / why |
|---|---|---|
| A. Minimal restyle | Keep the current structure; adjust borders, spacing, and type. | Cheapest, but it does not fix the ticket-below-catalog problem or the tablet gap. Rejected. |
| B. Refined hybrid (chosen) | Keep the task tabs and the web shell; rebuild the sale around a **product/service card grid**, a **phone cart bar + bottom sheet**, a **tablet left-cards/right-cart panel**, a dedicated payment screen, a status rail, and a cart panel. Keep the teal accent and the document layer. | Fixes the concrete findings while preserving the product’s trust surface. It is recognizable as this product, not a competitor clone. |
| C. Full competitor clone | Adopt a photo tile grid, saved carts, loyalty, restaurant-style checks, and a branded color system. | Adds scope and features outside the PRD; copies surface patterns without the domain. Rejected. |

**Chosen:** B. The direction is named **Meja** (the counter/workbench). It extends the existing “Lembar” document idea: a product grid that acts as the shelf, one raised cart panel/sheet, a strong total, and one teal accent.

---

## 7. What would falsify this recommendation

The direction should be revised if any of these are observed in a real usability session or device pilot:

1. Cashiers do not notice or tap the cart bar, so the sheet is rarely opened; a permanently split phone screen (catalog top / cart bottom) is faster.
2. The 600–767 dp rail + cards + cart bar/sheet tests slower than a two-pane at 600 dp on the actual tablet.
3. The 3-up payment method control causes method-selection errors compared with 56 dp rows (measure wrong-method rate).
4. Long Indonesian part names force too much wrapping in the 340 px cart panel; the panel needs a wider pane or a different row layout.
5. Stacked web records below 768 test slower than a horizontally scrollable table for back-office users; the breakpoint should move down.
6. The product-card grid is slower than a dense list for the top 20 parts (measure add-to-cart time and mis-taps).
7. The phone cart bottom sheet hides the catalog long enough to slow repeat adds; the cart bar/sheet should become a split or a persistent mini-cart.

These are testable without changing the domain. The prototype is the stimulus for that test.

---

## 8. Sources

All URLs accessed **2026-11-30**. Public help-center images were viewed for research only.

**Square**
- Build your customer’s cart — https://squareup.com/help/us/en/article/8238-build-your-customer-s-cart-in-the-square-retail-pos-app
- Set up item grid — https://squareup.com/help/us/en/article/8334-set-up-item-grid
- Process offline payments — https://squareup.com/help/us/en/article/7777-process-card-payments-with-offline-mode

**Loyverse**
- How to make sales — https://help.loyverse.com/help/make-sales
- Offline use of Loyverse POS — https://help.loyverse.com/help/offline-work-of-pos

**Toast**
- Manage orders — https://support.toasttab.com/en/article/New-POS-Experience-Ordering-Screens
- Manage payments — https://support.toasttab.com/en/article/New-POS-Managing-Payments
- Use Toast in offline mode — https://support.toasttab.com/en/article/Using-Toast-in-Offline-Mode

**Shopify**
- Quick reference — processing a sale — https://help.shopify.com/en/manual/sell-in-person/shopify-pos/process-sales-transaction
- Offline checkout — https://help.shopify.com/en/manual/sell-in-person/shopify-pos/selling-offline/offline-checkout
- Offline features — https://help.shopify.com/en/manual/sell-in-person/shopify-pos/selling-offline/offline-features

**Component/framework research (used in ADR-0003)**
- React Native Reusables — https://reactnativereusables.com/docs
- React Native Reusables repository (MIT) — https://github.com/founded-labs/react-native-reusables
- NativeWind installation — https://www.nativewind.dev/docs/getting-started/installation
- rn-primitives — https://rnprimitives.com/
- gluestack-ui v3 release — https://gluestack.io/ui/docs/changelog/v3-release
- gluestack-ui benchmarks — https://gluestack.io/ui/docs/home/performance/benchmarks
- Tamagui 2 — https://tamagui.dev/blog/version-two
- Expo UI — https://docs.expo.dev/versions/latest/sdk/ui/
- Expo UI stable announcement — https://expo.dev/blog/expo-ui-stable-sdk-56

---

## 9. Sample limits

- No user interviews, usability tests, or field observation. All user-behaviour claims are `[INT]` or `[UNV]`.
- No new real-device capture of the current mobile app in this session. Prior Infinix X6882 evidence is quoted from `docs/STATUS.md`; it is not re-run.
- No new live render of the current web app in this session. Prior Chromium evidence is quoted from `docs/STATUS.md`.
- Competitor observations are from public documentation and two public screenshots; they describe patterns, not measured performance.
- TalkBack and 80 mm printing are out of scope by founder decision. No screen-reader or 80 mm claim is made.
- The prototype uses synthetic data. Names, plates, phone fragments, and amounts are invented for demonstration and are not real customer data.
