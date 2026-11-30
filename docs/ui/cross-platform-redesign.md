# Cross-platform POS redesign — direction, flows, and screen specifications

**Design language:** **Meja** (the counter/workbench), an evolution of Lembar
**Date:** 2026-11-30
**Status:** Direction, shell, cart model, responsive defaults, and ADR path approved by the founder on 2026-11-30; detailed screen implementation is pending. No production code, dependency, schema, API, test, CI, or deployment change was made.
**Prototype:** `docs/ui/prototype/index.html` (static, synthetic data)
**Research:** `docs/ui/research/cross-platform-pos-redesign-2026-11-30.md`
**Component/icon ADR:** `docs/adr/0003-mobile-component-framework.md`

---

## 1. The direction

### 1.1 One sentence

A workshop counter where the **product grid is the shelf**, the **cart is always one tap away** (a panel on tablet, a cart bar + bottom sheet on phone), and the **total is the strongest thing on screen** — not a dashboard of cards.

### 1.2 What changes from the current product

| Current | Meja |
|---|---|
| Catalog and cart share one long scroll; the cart is below the product list. | A **product tile grid**; the cart is a **raised right panel** on tablet and a **cart bar + bottom sheet** on phone. The total is pinned; Pay is pinned on tablet and one tap away on phone. |
| Every product row and cart line is a bordered card with the same weight. | **Product tiles and one cart panel** carry the cards; section headers are text, and a cart line is not a card inside a card. Product tiles have a real tap target and a visible add affordance. |
| `Spare part \| Jasa` is an add-filter; “Tambah spare part” only switches it. | Category tabs are honest filters; adding is always the tile action. The empty-cart actions are removed or relabelled. |
| Three 56 dp payment-method rows plus a keypad. | A 3-up **method control** (56 dp) plus the keypad; the whole keypad fits at 360 dp. |
| Badges carry status; the 3 px status rail exists in the design system but is not implemented. | **Status rail + text label** on every queue/order row; color is secondary. |
| Tablet is a stretched phone. | 600–767 dp: rail + product grid + cart bar/sheet. ≥768 dp: rail + product card grid + right cart panel. |
| Web tables scroll horizontally below 768. | Below 768, tables become **stacked label/value records**; above, the ruled table remains. |
| Outlet context disappears when the web sidebar is off-canvas. | An **outlet chip** stays in the web top bar below 1024. |

### 1.3 Why it is not a generic template

- **The product grid is the shelf.** Product and service tiles are the main tap target: name, code, stock/duration, price, and a visible add control. The cart is one raised panel, not another stack of cards.
- **Cards earn their place.** Only product tiles, the cart panel, and overlays are cards. Section headers are text; cart lines are ruled, not nested cards. This is the deliberate answer to both “too flat” and “card soup”.
- **The cart is always reachable.** On a phone, a persistent cart bar opens a bottom sheet without leaving the catalog; on a tablet, the cart panel is always visible on the right. The total is the strongest number.
- **Counter frame.** A deep petrol header/rail/sidebar holds the navigation and identity against a paper work surface; the job strip carries the plate in mono. This is the structural contrast that prevents the “default mobile app” look.
- **One accent, three signals.** Petrol teal means “act/selected”. Amber means “pending/offline/low stock”. Red means “conflict/destructive”. Nothing else gets color.
- **Plate and document layer.** Plates, invoice numbers, and quantities use IBM Plex Mono; money uses tabular Inter. The interface survives a photo of a dirty screen.
- **Depth with a job.** Product tiles use a 1 px border and a low shadow; the cart panel and bottom sheet use a stronger elevation. There are no gradients, glows, or decorative shadows.

### 1.4 Anti-AI / anti-generic checklist

| Tell | Avoided by |
|---|---|
| Gradient hero / purple-blue SaaS palette | No gradients; six named material colors; teal is the only accent. |
| Card soup, identical radii/shadows on everything | Product tiles and one cart panel only; section headers are text; cart lines are ruled; no card inside a card. |
| Emoji icons / stock illustrations | Lucide product icons; no illustrations or photos. |
| Decorative dashboards | Report is a table + one directly labelled chart; no invented metrics. |
| Excessive pills/badges | Status chips are rectangular and only where status changes an action. |
| All-caps eyebrows / numbered sections | Sentence case; section headers are a single line; numbers only on real documents (invoice, plate, quantity). |
| Wall of equal-weight controls | One primary action per screen; secondary actions are quieter; destructive is separated. |
| UI copy that sounds like a chatbot | Plain Bahasa Indonesia, active verbs, exact amounts, no apologies or filler. |
| “Everything is a card” mobile | Cards are limited to product/service tiles, the cart panel, and overlays; the rest is ruled content. |
| Fake data that looks real | Synthetic names/plates/amounts, explicitly labelled in the prototype meta. |

---

## 2. Tokens

The token source remains `docs/ui/tokens.json` → `packages/design-tokens`. This proposal **does not create a second palette**. It changes usage and adds a small number of layout/type roles. Values below are the proposed additions or clarifications; implementation must add them to `tokens.json` and regenerate.

### 2.1 Core color (six working values + structural frame)

| Name | Light | Dark | Role |
|---|---|---|---|
| **Ink** `text.primary` | `#14191B` | `#E8EDEA` | Body, headings, table cells. |
| **Paper** `bg.canvas` | `#EDEFE9` | `#0F1416` | Page canvas; low glare, enough value to separate white sheets. |
| **Frame** `bg.frame` | `#0B3B37` | `#0B1213` | Header, tablet rail, web sidebar; structural, not decorative. **V5 proposal**; toggle `frame=light` preserves the approved light baseline. |
| **Sheet** `bg.surface` | `#FFFFFF` | `#171D1F` | Working surfaces, tables, inputs. |
| **Steel** `border.strong` | `#7C8A83` | `#667873` | Input/control boundaries (3:1). |
| **Petrol** `accent.default` | `#0E6E66` | `#66D6C4` | Primary action, active nav, focus. |
| **Amber** `status.warning.fg` | `#7A4A00` | `#F2C06B` | Pending, offline, provisional, low stock. |

Supporting values stay as they are: `bg.surfaceSunken` `#EDF0ED`, `border.default` `#C9D0CB`, `border.subtle` `#E1E5E1`, status red/green, `text.secondary` `#4A5559`, `text.muted` `#5F6B66`. Frame text is `#F4F8F5` light / `#E8EDEA` dark; frame muted is `#A9C6BF` / `#8C9994`.

**New surface tint:** `bg.ticket` — `#FAFBF9` light / `#161E20` dark. Used for the tablet cart panel and the expanded cart header, never for a decorative card.

**Usage rules**

- `accent.default` is for the one primary action, the active nav item, and focus. It is not a heading color or a decorative underline.
- `status.warning` is the only amber; it never means “brand”.
- `status.danger` is the only red; it never means “sale” or “important”.
- `border.strong` is for controls and the ticket’s outer edge. Repeated rows use `border.subtle`. Cards/panels use `border.default`. This corrects the current mobile `Card`, which uses `border.strong` for every card.
- The frame is a structural color block in the **v5 proposal**: dark petrol header/rail/sidebar, not a gradient or a decorative hero. It exists to separate navigation from the paper work surface. The approved pre-v5 light frame remains available with the prototype’s **Frame → Terang** toggle (`?frame=light`); the dark frame needs founder approval before it is locked into the design system.
- No gradients. No colored glows. No colored card backgrounds except semantic status fills.

### 2.2 Typography

Keep **Inter** (UI, body, money) and **IBM Plex Mono** (plates, document numbers, ticket quantities, receipt). No new font dependency.

| Token | Size / line | Weight | Use |
|---|---|---|---|
| `title.lg` | 28 / 36 | 600 | Web page title |
| `title.md` | 20 / 28 | 600 | Mobile pushed-screen title, section title |
| `title.sm` | 18 / 26 | 600 | Screen header, sheet title |
| `body.lg` | 16 / 24 | 400 | Form inputs, mobile body |
| `body` | 14 / 20 | 400 | Default body |
| `body.strong` | 14 / 20 | 600 | Emphasis, table total |
| `label` | 13 / 18 | 500 | Field labels, compact buttons |
| `table` | 13 / 18 | 400 | Table cells |
| `table.header` | 12 / 16 | 600 | Column headers, sentence case |
| `caption` | 12 / 16 | 400 | Metadata, helper, timestamps |
| `mono` | 13 / 18 | 400 | Plate, invoice, technical reference |
| `ticket.qty` | 12 / 16 | 400 mono | Quantity in the ticket |
| `ticket.name` | 13 / 17 | 400/500 | Ticket line name |
| `product.name` | 14 / 18 | 600 | Product/service tile name |
| `product.price` | 15 / 20 | 600 | Product/service tile price |
| `summary.value` | 20 / 26 | 600 | Beranda summary number |
| `ticket.amount` | 13 / 18 | 600 | Line amount |
| `counter.total` | 22 / 28 | 600 | Bottom cart bar / cart total |
| `numeric.xl` | 28 / 34 | 600 | Cash received / change |
| `numeric.xxl` | 36 / 42 | 600 | Tablet payment amount (optional) |
| `receipt` | 11 / 16 | 400 mono | 32-column paper preview |

Rules: one large number per screen; money never abbreviates (`Rp 390.720`, not `Rp 390,7 rb`); Unicode minus; plates in mono; no all-caps except receipt stamps (`SALINAN`, `DIBATALKAN`, `SALINAN LOKAL — BELUM TERSINKRON`).

### 2.3 Spacing and layout

- Base 4, rhythm 8. Scale: `0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80`.
- Phone edge: 16 (12 at ≤389).
- Tablet edge: 20; cart pane 340.
- Web gutter: 32 at ≥1024, 24 at 768–1023, 16 at 480–767, 12 at <480.
- Product tile min-height 118; cart line 48 controls; list row 56; table row 44.
- Controls: 48 dp minimum on phone/tablet touch surfaces; 56 dp primary. On dense web mouse-first tables, 44 px is the absolute minimum. No touch control below 48 dp.
- Web content max width 1440; prose max 68ch.

**New size roles**

| Token | Value | Use |
|---|---|---|
| `size.tabBarFive` | 72 | Five-tab phone bar |
| `size.saleAction` | 56 | Raised center Jual action |
| `size.productTile` | 118 | Product/service card minimum height |
| `size.cartBar` | 68 | Phone cart bar above the tab bar |
| `size.cartPane` | 340 | Tablet right cart panel |
| `size.cartSheetMax` | 82% | Phone cart bottom sheet maximum height |
| `size.rail` | 76 / 84 | Tablet rail at 600–767 / ≥768 |
| `size.sidebar` | 248 | Web sidebar (proposed reduction from 264 to give tables 16 px) |
| `size.topBar` | 56 | Web top bar |
| `size.webNav` | 44 | Web sidebar item |

### 2.4 Radius, border, elevation

- Radius: 2 (badges/rail ends), 4 (buttons/inputs/tabs), 6 (product tile/cart/panels), 8 (popovers), 16 (mobile sheet top corners). No pills except avatars and PIN dots.
- Border: 1 px `border.subtle` for rows; 1 px `border.default` for panels; 1 px `border.strong` for controls and the ticket outer edge; 3 px status rail; 2 px focus ring with 2 px offset.
- Elevation: 0 for page/tables/inputs; 1 for product tiles and sticky bars; 2 for the cart panel and dropdowns/toasts; 3 for modals/sheets. Product tiles use a two-layer shadow (inset top highlight + soft drop) so white sheets separate from the paper canvas; the cart panel and sheet use stronger elevation. Shadow is functional separation, not decoration.

### 2.5 Motion

80 ms instant, 120 ms fast, 180 ms base, 240 ms slow, 0 ms reduced. Easing `cubic-bezier(0.2, 0, 0, 1)` in, `cubic-bezier(0.4, 0, 1, 1)` out. Motion only explains a user-caused state change: cart sheet open, product tile press, row highlight after add, sync status change. No page-load choreography, no looping pulse, no parallax, no bounce. Honor reduced motion.

---

## 3. Responsive system

### 3.1 Breakpoints

| Class | Width | Mobile app | Web |
|---|---|---|---|
| Compact | < 600 dp | 5 tabs (Beranda, Pesanan, Jual center, Stok, Lainnya); 2-column product grid; cart bar + bottom sheet. | — |
| Medium | 600–767 dp | 76 dp rail with all menus; 2-column product grid; cart bar + bottom sheet. | Web phone/tablet browser: off-canvas nav; stacked records < 768. |
| Expanded | 768–1023 dp | 84 dp rail; 2-column product grid + right cart panel. | Off-canvas nav; two-column forms only if they fit; tables full width. |
| Large | ≥ 1024 dp | 84 dp rail; 3-column product grid at ≥ 1200 + right cart panel. | Persistent 248 px sidebar; detail/form two columns at ≥ 1200. |
| Web wide | ≥ 1440 px | — | Content max 1440; side gutters grow. |

### 3.2 Mobile phone (360/390/412)

```
┌────────────────────────────────────┐
│ Outlet            [sync status]    │ 56
├────────────────────────────────────┤
│ [Pelanggan] [Kendaraan]            │ 48
│ [Cari spare part atau jasa]        │ 48
│ Spare part | Jasa | Paket servis   │ 48
├────────────────────────────────────┤
│ Spare part                         │
│ ┌──────────────┐ ┌──────────────┐  │
│ │Kampas rem    │ │Oli Shell     │  │
│ │BRK-1042  6   │ │OLI-0771 14   │  │ 118
│ │Rp185.000  [+]│ │Rp92.000   [+]│  │
│ └──────────────┘ └──────────────┘  │
│ ┌──────────────┐ ┌──────────────┐  │
│ │Busi NGK  3   │ │Filter udara  │  │
│ │BUS-2210  [+] │ │FLT-3302  [+] │  │ 118
│ └──────────────┘ └──────────────┘  │
│ Jasa                               │
│ ┌──────────────┐ ┌──────────────┐  │
│ │Pasang kampas │ │Servis ringan │  │
│ └──────────────┘ └──────────────┘  │
├────────────────────────────────────┤
│ [cart 3] Jual · Keranjang · 3 item │ 68
│          Rp 390.720        Lihat > │
├────────────────────────────────────┤
│ Beranda  Pesanan  [Jual]  Stok  Lainnya │ 72+safe
└─────────────────────────────────────────┘
```

Product/service tiles are two columns. Each tile has a category label, stock or duration, a 2-line name, code, price, and a visible add control; the whole tile is the tap target. The **cart bar** is always visible above the tab bar; it shows item count and total, and opens a **bottom sheet** (max 82% height) with the cart lines, steppers, totals, “Lanjut bayar”, and “Lihat rincian”. The center Jual action is the only sale entry on root screens; there is no second Jual action docked above the tab bar. The full `keranjang` screen remains for discount and detailed editing. On root screens, the cart bar and tab bar are two jobs (action vs navigation); two **action** bars are never stacked.

### 3.3 Mobile tablet (600–767 vs ≥768)

```
600–767 (rail + product grid + cart bar)     ≥768 (rail + cards + right cart)
┌──┬──────────────────────────────┐          ┌──┬──────────────────┬──────────┐
│  │ Outlet          [sync]       │          │  │ Outlet   [sync]  │ Keranjang│
│  ├──────────────────────────────┤          │  ├──────────────────┤ 3 item   │
│  │ search / categories          │          │  │ search/categories│──────────│
│  │ ┌─────────┐ ┌─────────┐      │          │  │ ┌───────┐┌─────┐ │ Pelanggan│
│  │ │ product │ │ product │      │          │  │ │product││prod.│ │ B 1842   │
│  │ └─────────┘ └─────────┘      │          │  │ └───────┘└─────┘ │──────────│
│  │ ┌─────────┐ ┌─────────┐      │          │  │ ┌───────┐┌─────┐ │ line 1   │
│  │ │ product │ │ product │      │          │  │ │product││prod.│ │ line 2   │
│  │ └─────────┘ └─────────┘      │          │  │ └───────┘└─────┘ │ line 3   │
│  ├──────────────────────────────┤          │  │                  │──────────│
│  │ [cart] Jual · Keranjang · 3 item │          │  │                  │ subtotal │
│  └──────────────────────────────┘          │  │                  │ PPN      │
│                                             │  │                  │ total    │
│                                             │  │                  │ [Bayar]  │
└──┴──────────────────────────────┘          └──┴──────────────────┴──────────┘
```

At **≥768 dp** the sale is the founder-requested two-pane: **left product/service cards, right cart panel** (340 px) with customer/vehicle/mechanic context, editable lines (48 dp steppers), subtotal/PPN, total, and Pay. The product grid is two columns; at ≥1200 dp it becomes three, and the cart stays 340. At **600–767 dp** the two panes would squeeze the cards, so the layout keeps the rail (which carries all menus) + two-column product grid + cart bar/sheet; this is a deliberate compact-tablet exception, not a stretched phone.

### 3.4 Web phone/tablet/desktop

```
≥1024                                  <1024
┌──────────┬──────────────────────┐    ┌──────────────────────────┐
│ brand    │ top bar   [outlet]   │    │ ☰  title   [outlet] [me] │ 56
├──────────┼──────────────────────┤    ├──────────────────────────┤
│ nav      │ page title  [action] │    │ page title    [action]   │
│          │ filters              │    │ filters                  │
│          │ ruled table          │    │ table or stacked records │
│          │                      │    │                          │
│ outlet   │                      │    │                          │
└──────────┴──────────────────────┘    └──────────────────────────┘
```

- Sidebar 248 px at ≥1024; 72 px collapsed rail is a later option, not required by this redesign.
- <1024: off-canvas drawer; the top bar keeps the outlet chip so outlet scope is never hidden.
- <768: table rows become stacked records: label left, value right; first cell (record identity) is a block with the label above the value. No page-level horizontal overflow. The table’s `<caption>` remains for screen readers.
- <480: page header actions wrap; panel header stacks; top-bar date suffix hides; report summary becomes 1-column (12-digit safe), 2×2 only at 480–1199, 4-up at ≥1200.

### 3.5 Density table

| Surface | Row | Control | Notes |
|---|---|---|---|
| Phone product tile | 118 | whole tile; add affordance 36 visual | 2 columns; 2-line name; price and add on the bottom. |
| Phone cart bar | 68 | 68 | Count, total, “Lihat”; opens the sheet. |
| Phone cart line | — | 48 stepper/remove | Sheet lines scroll; totals and actions fixed. |
| Phone list | 56 | 48 | Stock, settings, orders. |
| Phone primary | — | 56 | Sheet/action bar. |
| Tablet product tile | 118 | whole tile | 2 columns; 3 at ≥1200. |
| Tablet cart panel | — | 48 | 340 px; lines scroll, totals/pay fixed. |
| Web table | 44 | 44 | 13 px text; 44 px is the dense web minimum. |
| Web nav | 44 | 44 | Sidebar/drawer; web pointer target. |
| Web form | — | 44 | 16 px input text; 44 px web minimum. |

---

## 4. Navigation and flows

### 4.1 Mobile shell

Use **five tabs**: Beranda, Pesanan, **Jual (center, raised)**, Stok, Lainnya. The center Jual is the one unmistakable action; on Jual it is current and the cart bar owns the bottom. **Beranda** is the dashboard: today’s summary, items that need action, and the menu grid for destinations that do not fit in the five tabs (Pelanggan, Kendaraan, Laporan, Log audit, Pengguna, Outlet, Pengaturan, Printer & sinkron). The **tablet rail carries all menus** because there is room, so the Beranda menu grid is phone-only. A Mechanic has no Jual action (four tabs: Beranda, Pesanan, Stok, Lainnya).

```mermaid
flowchart TD
  A[Launch] --> B{Sesi perangkat?}
  B -- Ada PIN --> C[Kunci: PIN 6 digit]
  B -- Belum --> D[Masuk online]
  C --> E{Beranda / Pesanan / Stok / Lainnya}
  D --> E
  E --> N[Beranda: ringkasan + menu]
  E --> J[Pesanan: antrean + server]
  E --> L[Stok: baca saja]
  E --> M[Lainnya: outlet, sync, shift]
  E -. tab Jual .-> F[Jual: kartu produk + cart bar]
  F --> G[Bottom sheet keranjang / Keranjang penuh]
  G --> H[Pembayaran]
  H --> I[Struk]
  I --> F
  J --> K[Konflik]
  K --> J
  M --> C
```

Role rules remain: Mechanic sees Beranda/Pesanan/Stok/Lainnya and no Jual action; Cashier sees the five tabs with stock read-only; Owner/Admin see the five tabs and full stock actions. Beranda menus are role-filtered; no role sees a dead destination.

### 4.2 Sale → payment → receipt

```mermaid
flowchart LR
  A[Jual: kartu produk] -->|tap kartu| B[Tambah ke keranjang]
  B -->|cart bar| C[Bottom sheet keranjang]
  C -->|Lanjut bayar| D[Pembayaran]
  D -->|Tunai| E[Uang diterima + kembalian]
  D -->|Transfer/QRIS| F[Referensi]
  E --> G{Valid?}
  F --> G
  G -- Tidak --> D
  G -- Ya --> H[Simpan lokal / idempotent]
  H --> I[Struk]
  I -->|Cetak| J{Printer?}
  J -- Gagal --> K[Sheet: coba lagi / PDF / bagikan]
  J -- OK --> L[Selesai]
  I -->|Baru| A
```

The domain rules are unchanged: jasa requires a vehicle; non-cash cannot exceed the remaining balance; cash overpayment becomes change; the local commit happens before any network call; double-tap is guarded; a replay returns the original result.

### 4.3 Offline, sync, conflict

```mermaid
flowchart TD
  A[Sale] --> B{Online?}
  B -- Ya --> C[Commit lokal + kirim]
  B -- Tidak --> D[Commit lokal + antrean]
  C --> E{Server accept?}
  E -- Ya --> F[Tersinkron]
  E -- Konflik stok --> G[Perlu tinjauan]
  D --> H[Antrean: menunggu]
  H -->|Koneksi kembali| C
  G --> I[Keputusan konflik]
  I -->|Override Admin/Owner + alasan| J[Stok server turun + ledger OVERRIDE]
  I -->|Batalkan + alasan| K[Refund tunai + stok tidak turun]
  I -->|Tinjau nanti| G
```

Offline is a persistent banner, not a toast. Stock from cache is labelled “Stok sementara” with cache time. The conflict decision is blocking; “Tinjau nanti” leaves a persistent badge. Money is locally authoritative; stock is server-authoritative; no silent resolution.

### 4.4 Outlet and shift

```mermaid
flowchart TD
  A[Lainnya] --> B[Outlet aktif]
  B --> C{Outlet ini punya antrean?}
  C -- Ya --> D[Tolak ganti + buka antrean]
  C -- Tidak --> E{Online?}
  E -- Tidak --> F[Tolak ganti: butuh koneksi]
  E -- Ya --> G[Ganti outlet + muat cache]
  A --> H[Ganti pengguna / Kunci]
  H --> I[PIN 6 digit]
  A --> J[Keluar]
  J --> K{Ada antrean?}
  K -- Ya --> L[Sinkronkan dulu / tetap / hapus lokal]
  K -- Tidak --> M[Hapus sesi + cache]
```

### 4.5 Web shell

```mermaid
flowchart TD
  A[Login] --> B[Back-office shell]
  B --> C[Beranda]
  B --> D[Transaksi]
  D --> E[List + filter]
  E --> F[Detail]
  F --> G[Cetak / Batalkan]
  E --> H[Transaksi baru]
  B --> I[Produk & Jasa]
  B --> J[Pelanggan]
  B --> K[Kendaraan]
  B --> L[Stok]
  B --> M[Laporan]
  B --> N[Log audit]
  B --> O[Pengguna / Outlet / Pengaturan]
```

The web is the management surface, not the offline sale surface. Its navigation density is intentional; only the record layout changes below 768.

---

## 5. Screen specifications

### 5.1a Mobile — Beranda (dashboard)

| Item | Specification |
|---|---|
| Purpose | Give the shift a starting point: today’s numbers, what needs action, and the menus that do not fit in five tabs. |
| Hierarchy | 1) items needing action; 2) today’s summary; 3) menu grid. |
| Composition | Header (outlet/date, sync); summary strip (Penjualan, Transaksi, Rata-rata, Perlu tindakan); action list (conflict, pending sync, low stock) with status rails; **menu grid** (Pelanggan, Kendaraan, Laporan, Log audit, Pengguna, Outlet, Pengaturan, Printer & sinkron); tab bar. |
| Components | `SummaryStrip`, `ActionRow`, `MenuGrid`, `MenuTile`, `SyncChip`. |
| States | Loading summary; no sales today (explicit zeros); summary error (`—`, retry); no actions (“Tidak ada tindakan”); conflict present; offline (cached summary labelled); role-filtered menus. |
| Copy | “Ringkasan hari ini”; “Penjualan”; “Transaksi”; “Rata-rata”; “Perlu tindakan”; “Tinjau”; “Sinkron”; “Menu”. |
| Responsive | Phone <480: 1-column summary (12-digit safe), 2-column menu grid; 480–767: 2×2 summary; 600–767 menu grid hidden because the rail carries all menus; 768–1199: 2×2 summary; ≥1200: 4-column summary. |
| Existing route/component | New `/` route (currently Beranda); `apps/web` reports/catalog data; mobile local cache. |

### 5.1 Mobile — Jual (sale)

| Item | Specification |
|---|---|
| Purpose | Start a sale from the center Jual action; find a product/service and add it; keep the cart one tap away and the total visible. |
| Hierarchy | 1) product/service tiles; 2) cart bar (phone) or cart panel total (tablet); 3) search/category; 4) context chips. |
| Composition | Header (outlet, role, sync); customer/vehicle context; search; category tabs; section headers (“Spare part”, “Jasa”); **product grid** of tiles; **phone cart bar**; **tablet cart panel**; tab bar. |
| Components | `ProductGrid`, `ProductCard`, `PhoneCartBar`, `CartPanel`, `CartSheet`, `CartLine`, `CategoryTabs`, `SyncChip`. |
| Tokens | `bg.canvas`, `bg.surface`, `bg.ticket`, `border.subtle`/`border.default`/`border.strong` (controls), `accent.default`, `status.warning`, `elevation.1`/`elevation.2`. |
| Interaction | Tap a tile to add; the tile press state and a polite live region announce “`{name}` ditambahkan. Total `{total}`.”; the phone cart bar opens the bottom sheet; the tablet cart panel lines have steppers/remove; Pay goes to payment. |
| States | Loading = skeleton **product cards**; empty catalog with retry; no search results; offline banner + provisional stock; low stock label; disabled tile at zero stock; long names 2-line clamp; outlet unavailable; discount cap notice. |
| Copy | “Cari spare part atau jasa”; “Sering dipakai”; “Stok 6”; “Stok sementara · 10.38”; “Jual · Keranjang · 3 item”; “Lihat”; “Bayar”. |
| Responsive | <768: 2-column product grid + cart bar + bottom sheet. ≥768: 2-column product grid (3 at ≥1200) + right cart panel (340). 600–767: rail + product grid + cart bar/sheet. |
| Existing route/component | `apps/mobile/app/(tabs)/index.tsx`; `components/ui.tsx`; `components/chrome.tsx`; `components/forms.tsx`. |

### 5.2 Mobile — Keranjang (cart panel / sheet / full ticket)

| Item | Specification |
|---|---|
| Purpose | Review and edit the sale without losing the catalog context. |
| Hierarchy | Total/Pay > line items > totals breakdown > discount. |
| Composition | **Tablet:** right cart panel with header/count, context, editable lines (stepper, unit price, remove), subtotal/PPN/total, Pay. **Phone:** bottom sheet with grip, header/count, editable lines, totals, “Lanjut bayar”, “Lihat rincian”. **Full screen:** one ticket sheet with discount and detailed totals. |
| Components | `CartPanel`, `CartSheet`, `CartLine`, `Stepper`, `TicketSheet`, `TotalRow`. |
| States | Empty (no dead screen); pricing error shows `—` and a reason; discount above cap shows a warning and requires approval; long names wrap; remove has 5 s undo; clear asks for confirmation. |
| Copy | “Keranjang”; “3 item”; “Kosongkan”; “Subtotal”; “PPN 11%”; “Total”; “Lanjut bayar”; “Lihat rincian”. |
| Responsive | Phone: bottom sheet (max 82%) + full `keranjang`. Tablet ≥768: persistent right panel. The full screen is for discount/detail, not the default path. |
| Existing route/component | `app/(tabs)/index.tsx` cart section; `SaleProvider`; `pricing`. |

### 5.3 Mobile — Pembayaran

| Item | Specification |
|---|---|
| Purpose | Take payment and show change before commit. |
| Hierarchy | 1) cash received / change in the dark hero; 2) amount due; 3) method; 4) keypad; 5) Pay. |
| Composition | Header; **job strip** (plate, customer, vehicle); offline banner; **dark amount hero** (“Sisa tagihan”, “Uang diterima” clamp(28px, 8.5vw, 34px), “Kembalian”); 3-up method control (Tunai/Transfer/QRIS) + hint; quick amounts (`Uang pas`, `Rp 400.000`, `Rp 500.000`); keypad 4×3 (56); fixed action bar (Batal + “Bayar Rp …”). |
| States | No bill (empty state); exact cash; overpay/change; non-cash over balance (inline error); split partial (remaining visible); jasa without vehicle (blocking notice + “Pilih kendaraan”); saving (button “Menyimpan…”, disabled); offline (local commit note); failure before commit (inline, nothing recorded); failure after commit (saved locally, do not pay again). |
| Copy | “Sisa tagihan”; “Uang diterima”; “Kembalian”; “Uang pas”; “Bayar Rp 390.720”; “Menyimpan…”. |
| Responsive | 3-up control at all phone widths; keypad fully visible at 360; tablet can use `numeric.xxl` and the cart-panel context. |
| Existing route/component | `app/jual/bayar.tsx`; `NumericKeypad`; `SaleProvider.checkout`; `domain/sale.planPayments`. |

### 5.4 Mobile — Struk

| Item | Specification |
|---|---|
| Purpose | Confirm the sale and output a receipt. |
| Hierarchy | 1) saved/paid confirmation; 2) paper; 3) print/share/PDF. |
| Composition | Header (back, invoice); **dark receipt summary band** (total, change, method, time, plate); paper-white 32-column preview in a horizontal scroll container; actions (Cetak primary, Bagikan/PDF secondary); offline/local stamp. |
| States | Loading; not found; print success; print failure sheet (retry, PDF, share); offline local copy (`SALINAN LOKAL — BELUM TERSINKRON`); reprint (`SALINAN`); voided (`DIBATALKAN`); server status unverified (refuse output with an explicit message). |
| Copy | “Pembayaran tersimpan”; “Cetak struk”; “Bagikan”; “Simpan PDF”; “Printer tidak terhubung”; “Coba lagi”. |
| Responsive | Paper is 32 columns; horizontal scroll on narrow phones; never reflow the paper. Tablet paper can be centered with more margin. |
| Existing route/component | `app/jual/struk/[clientKey].tsx`; `src/printing/**`; `PrintFailureSheet`. |

### 5.5 Mobile — Pesanan

| Item | Specification |
|---|---|
| Purpose | See what still needs the server, then the server’s orders. |
| Hierarchy | Antrean (local) > server orders; conflict is the loudest row. |
| Composition | Header; segmented “Antrean (n) / Server (n)”; queue section; order rows with 3 px rail + status label + total; conflict row opens the decision; server list. |
| States | Empty queue; empty server list; syncing; failed with retry time; conflict; foreign-outlet queue; outlet unavailable; offline (cached list note). |
| Copy | “Antrean perangkat”; “Menunggu sinkron”; “Perlu tinjauan”; “Gagal sinkron”; “Lunas”; “Belum lunas”; “Dibatalkan”. |
| Responsive | ≥1024 tablet: list + selected detail (optional in implementation; the phone list is the baseline). |
| Existing route/component | `app/(tabs)/pesanan.tsx`; `konflik/[clientKey].tsx`; `sinkron/index.tsx`. |

### 5.6 Mobile — Konflik

| Item | Specification |
|---|---|
| Purpose | Resolve a stock conflict with an explicit decision. |
| Hierarchy | What happened > local vs server > money taken > reason > decision. |
| Composition | Header; red conflict header; comparison table (item/local/server/shortfall); money taken/refund; warning; reason box (min 10 chars); actions (Override disabled for Cashier with reason; Batalkan + refund; Tinjau nanti). |
| States | Override permitted (Admin/Owner); denied (Cashier) with visible reason; reason too short; offline (decision requires connection); already resolved; load error. |
| Copy | “Stok busi tidak mencukupi”; “Kurang 2”; “Uang sudah diterima”; “Alasan keputusan (wajib, minimal 10 karakter)”; “Setujui dengan override”; “Batalkan transaksi & refund”; “Tinjau nanti”. |
| Existing route/component | `app/konflik/[clientKey].tsx`; `sync/resolve-conflict`. |

### 5.7 Mobile — Stok

| Item | Specification |
|---|---|
| Purpose | Look up stock and low-stock items; no writes on mobile. |
| Hierarchy | Search/filter > item rows > stock number. |
| Composition | Header with cache time; offline/provisional notice; search; “Semua / Menipis” segmented; list rows with name, code, min, stock (right), low badge. |
| States | Loading; empty; low filter empty; provisional; outlet unavailable; permission-denied adjustment (button absent or explains web-only). |
| Copy | “Stok sementara · cache 10.38”; “Menipis (3)”; “Penyesuaian stok dilakukan di back-office web agar masuk ledger append-only.” |
| Existing route/component | `app/(tabs)/stok.tsx`. |

### 5.8 Mobile — Lainnya / Masuk / Kunci

| Screen | Specification |
|---|---|
| **Lainnya** | User card; outlet active row (switch blocked offline/pending); sync row (last time, pending, conflict); conflict/queue row; shift (switch user, lock, printer); app (settings, privacy, sign out). Destructive sign-out shows the queue first. |
| **Masuk** | Product wordmark; “Masuk ke konter”; identifier + password; primary “Masuk”; offline-first explanation. No marketing hero. |
| **Kunci** | Current user; 6 PIN dots; keypad; “Ganti pengguna”; pending queue note; auto-lock copy. |

### 5.9 Web — Login

| Item | Specification |
|---|---|
| Purpose | Sign in; no marketing. |
| Composition | 380 px card on paper; brand mark + product name; title; one-line purpose; email/username + password; primary; session/security note. |
| States | Field errors; invalid credentials; network error; rate-limit/notice; loading. |
| Responsive | Card max 380; at 320 it fills with 20 px gutters; no horizontal overflow. |
| Existing route/component | `app/(auth-pages)/login/login-form.tsx`; `globals.css` `--auth-*`. |

### 5.10 Web — Shell and Transaksi list

| Item | Specification |
|---|---|
| Shell | 248 px sidebar ≥1024; off-canvas <1024; 56 px top bar; outlet chip in top bar <1024; skip link; `#konten-utama`. |
| List | Page title + description + “Transaksi baru”; **operational strip** (today’s sales, unpaid, review, average); filters (search, status, date); ruled table with dark header, `<caption>`, `aria-sort`, status rail + label, right-aligned total; pagination. |
| Responsive | ≥768 table; <768 stacked records (label/value, first cell block); <480 header actions wrap, panel header stacks; operational strip 4-up ≥1200, 2×2 480–1199, 1-column <480; no page overflow. |
| States | Loading skeleton; empty; error with retry; no-results with filter reset; permission-denied action absent; long customer/plate; outlet unavailable. |
| Existing route/component | `components/back-office/back-office-shell.tsx`; `app/(back-office)/orders/page.tsx`; `components/back-office/data-table.tsx`; `components/orders/orders-table.tsx`. |

### 5.11 Web — Detail and Form

| Screen | Specification |
|---|---|
| **Detail** | Header + invoice + time/cashier; print/void; line table; totals; status; customer/vehicle; payment; actions. ≥1200: main + 360 aside; <1200: single column. |
| **Form** | Customer/vehicle search; line add; item table; discount/mechanic/notes; summary; save draft / save & pay. ≥1200: form + 320 sticky summary; <1200: single column; <768: fields one column, item table stacked. |
| States | Validation errors; vehicle required for labor; discount cap; saving; unsaved-change confirmation; stock conflict on submit; permission-denied. |
| Existing route/component | `app/(back-office)/orders/[id]/page.tsx`; `orders/new/page.tsx`; `components/forms`. |

### 5.12 Web — Stok and Laporan

| Screen | Specification |
|---|---|
| **Stok** | Filter/search; table (item, code, stock, min, status); “Sesuaikan stok” (Owner/Admin); transfer link; audit note. <768 stacked records. |
| **Laporan** | Period; summary strip (total, transactions, average, discount); directly labelled daily chart; daily table below 768; top-items table; CSV export. Empty period returns explicit zeros, never invented rows. |
| States | Loading; empty period; error/retry; export permission; long item names; 320 px 1-column summary (12-digit safe); 2×2 at 480–1199; 4-up ≥1200. |
| Existing route/component | `app/(back-office)/inventory/page.tsx`; `reports/page.tsx`; `packages/core/report-period`. |

---

## 6. Web/mobile parity matrix

| Concern | Shared contract | Web | Mobile | Intentional difference |
|---|---|---|---|---|
| Color | Same semantic tokens; one teal accent; amber/red only for status | CSS custom properties | Theme object from `design-tokens` | None in meaning; density only. |
| Type | Inter + IBM Plex Mono; same roles | 24 px page title, 13 px table | 20 px pushed title, 14 px body, 20 px total | Scale step, not family. |
| Spacing | 4 base / 8 rhythm | 32/24/16 gutter | 16 screen edge (12 at 320) | Viewport density. |
| Radius | 2/4/6/8/16 | Same | Same | None. |
| Status | Rail 3 px + text label; lifecycle tones | Table row rail + chip | List row rail + badge | Chip shape may differ; words and color meaning do not. |
| Money | Integer rupiah; tabular; right aligned; `—` unknown | Table + summary | Cart bar/panel + ticket | Same formatting. |
| Plate | Mono, uppercase, no separators | Table + detail | Context chip + list | Same normalization. |
| Primary action | One filled accent action; same verb | Page header / sticky summary | Cart bar/sheet or cart panel Pay | Placement, not wording. |
| Navigation | Task-named; 5 tabs with center Jual; Beranda menus | Sidebar / off-canvas | 5 tabs + center Jual; tablet rail all menus | Platform convention; Jual is an action, not a tab. |
| Record list | Product tiles at 118 dp; table rows 44 | Table ≥768; stacked <768 | Product grid + right cart panel; cart bar/sheet <768 | Layout, not semantics. |
| Overlays | Sheet/dialog with scrim; focus return | Radix dialog/drawer | Cart sheet + owned sheet + `@rn-primitives` dialog (proposed) | Platform animation. |
| Offline | Persistent banner + text state | Banner; server-bound actions disabled | Banner + queue/conflict | Web is not the offline sale surface. |
| Receipt | 32-column paper; stamps | Browser print/PDF | Thermal/PDF/share | Output transport only. |
| Icons | Lucide, 1.75 stroke | Lucide | Lucide RN | None. |
| Theme | Light/dark from OS + toggle | `data-theme` | Theme provider | Same token names. |

A component may change layout between shells; it may not change its words, state semantics, or token values.

---

## 7. State coverage

| State | Jual | Keranjang | Bayar | Struk | Pesanan | Konflik | Stok | Web list/detail/form/report |
|---|---|---|---|---|---|---|---|---|
| Loading | skeleton | — | saving | loading | list loading | loading | list loading | skeleton |
| Empty | no cart / no results | redirect | no bill | not found | empty queue/server | — | empty / low empty | empty period / no results |
| Error | catalog error + retry | pricing `—` | inline error | load error | cache error | load error | read error | error + retry |
| Offline | banner + provisional | local commit note | local commit note | local stamp | cached note | requires connection | provisional note | banner; server actions disabled |
| Sync / conflict | chip + count | — | — | pending/local | queue + conflict | blocking decision | foreign queue | outlet/queue notices |
| Permission denied | role-filtered tabs | discount cap | no create_sale | — | mechanic filter | override disabled | adjust absent/explained | action absent |
| Disabled / pending | zero-stock row | Pay disabled if no pricing | Pay disabled until settled | print busy | retry disabled offline | override disabled | — | submit disabled while saving |
| Long content | 2-line clamp | wrap names | long amount/keypad | 32-col wrap | 2-line meta | long reason | long name | stacked rows / 2-line |
| Narrow phone | 360 | 360 | 360 | 360 | 360 | 360 | 360 | 320 |
| Receipt failure | — | — | — | sheet + fallbacks | — | — | — | print fallback |

The full copy bank additions and per-surface matrix are in `docs/ui/state-matrix.md` §7 (proposed).

---

## 8. Prototype

### 8.1 Files

| File | Purpose |
|---|---|
| `docs/ui/prototype/index.html` | All mock screens in one static document; screen/width/theme controller. |
| `docs/ui/prototype/styles.css` | Token CSS, components, container-query responsive layouts. |
| `docs/ui/prototype/prototype.js` | Screen/width/orientation/theme selector; no product logic. |
| `docs/ui/prototype/fonts/` | Inter 400/500/600 and IBM Plex Mono 400 (OFL), with license texts. |
| `docs/ui/prototype/shots/` | PNG evidence at the reviewed widths; `metrics.json`; `contrast.json`. |
| `docs/ui/prototype/VERIFICATION.md` | Commands, measured overflow/targets/contrast, limits. |
| `docs/ui/prototype/README.md` | How to view, screen list, data/license policy, limits. |

### 8.2 How to view

```sh
# run from the repository root
python3 -m http.server 8791 -d docs/ui/prototype
# open http://127.0.0.1:8791/index.html
```

The toolbar selects screen, width, orientation, and theme. `?screen=jual&w=390&theme=dark&chrome=0` opens a single frame with no toolbar. The prototype is static; it does not call the API, touch the database, or use real data.

### 8.3 Screen inventory

| Group | Screens |
|---|---|
| Phone | Beranda, Jual (product card grid + cart bar), Jual cart sheet, Jual offline, Jual empty, Jual loading, Jual error, Keranjang, Pembayaran, Struk, Struk print failure, Pesanan, Konflik, Stok, Lainnya, Masuk, Kunci. |
| Tablet | Beranda + the same Jual/Pesanan/Stok screens at 600/768/1024, portrait and landscape; the rail carries all menus; Jual adds the right cart panel at ≥768 and the cart bar/sheet at 600–767. |
| Web | Login, Transaksi list, Detail, Transaksi baru, Laporan, Stok. |

### 8.4 Evidence summary

- 59 captured configurations, 0 console errors, 0 page-level horizontal overflow, 0 phone/tablet targets below 48×48 dp and 0 web targets below 44×44 px in the measured set. See `docs/ui/prototype/VERIFICATION.md`.
- Contrast (light and dark) all measured text pairs ≥ 4.5:1; primary button 6.1:1 light / 10.79:1 dark. See `docs/ui/prototype/shots/contrast.json`.
- Dark mode reviewed on phone and web, including a dark receipt capture; receipt paper stays white.
- Loading and catalog-error states are rendered as their own screens (skeleton product cards + retry); the phone cart sheet and tablet cart panel are separate states.
- TalkBack and 80 mm are **NOT VERIFIED** and out of scope.

---

## 9. Implementation handoff

### 9.1 Files likely to change (next brief)

| Area | Files | Change |
|---|---|---|
| Tokens | `docs/ui/tokens.json`, `packages/design-tokens/src/generated/*` | Add `bg.ticket`, `ticket.*` type roles, `size.productTile`, `size.cartBar`, `size.cartPane`, `size.cartSheetMax`, `numeric.xxl`. Regenerate. |
| Mobile theme | `apps/mobile/src/theme/theme.ts` | Map new token names; no palette fork. |
| Mobile primitives | `apps/mobile/src/components/{summary-strip,menu-grid,product-card,product-grid,cart-panel,cart-sheet,phone-cart-bar,status-rail,method-select,app-sheet}.tsx` | New copy-owned components; `@rn-primitives` for dialog/tabs/switch per ADR-0003. |
| Mobile shell | `apps/mobile/app/(tabs)/_layout.tsx` | Five tabs with center Jual; Beranda; tablet rail all menus; role filtering. |
| Mobile Beranda | `apps/mobile/app/(tabs)/beranda.tsx` (new) | Summary + action list + role-filtered menu grid. |
| Mobile sale | `apps/mobile/app/(tabs)/jual.tsx` / sale route | Recompose product grid + phone cart bar/sheet + tablet cart panel; remove misleading empty-cart buttons. |
| Mobile payment | `apps/mobile/app/jual/bayar.tsx` | 3-up method control; offline banner; keep all validation. |
| Mobile receipt/orders/stock/settings | `struk/[clientKey].tsx`, `pesanan.tsx`, `konflik/[clientKey].tsx`, `stok.tsx`, `lainnya.tsx` | Apply rail/list patterns; replace core native alerts with in-app sheets. |
| Tablet | `app/(tabs)/_layout.tsx` + sale screen | Rail + product grid + right cart panel at ≥768; cart bar/sheet at 600–767. |
| Web shell | `components/back-office/back-office-shell.tsx` | Outlet chip in top bar <1024; 248 px sidebar (if approved). |
| Web table | `components/back-office/data-table.tsx`, `globals.css` | Stacked record mode <768; keep `<caption>`/`aria-sort`; no page overflow. |
| Web detail/form/report | `orders/[id]/page.tsx`, `orders/new/page.tsx`, `reports/page.tsx` | Two columns ≥1200; single below; direct labels + daily table. |

No API, schema, migration, auth, sync, money, stock, or printer behavior changes.

### 9.2 Phases

1. **Tokens + primitive spike** (1 day): add token names; spike `@rn-primitives/dialog` + `tabs`; verify Expo 58 build, dark theme, fonts, bundle delta. Update license inventory.
2. **Mobile shell + Beranda + sale**: 5 tabs with center Jual; Beranda summary/actions/menu grid; product grid, phone cart bar/sheet, tablet cart panel, status rail; verify 360/390/412 and 768/1024.
3. **Payment + receipt**: method control, offline banner, keypad fit at 360; receipt states unchanged except visual.
4. **Pesanan + Konflik + Stok + Lainnya**: rail rows, in-app sheets, outlet/sync hierarchy.
5. **Tablet**: rail + product grid + right cart panel; test 600/768/1024 portrait/landscape on the real device.
6. **Web responsive**: outlet chip, 248 sidebar (if approved), stacked records, detail/form two-column ≥1200, report table.
7. **Verification**: focused Jest/RNTL, web DOM tests, Playwright screenshots at 320/390/768/1024/1440, contrast/touch checks, real-device smoke, `scripts/check.sh` once on the frozen candidate.

### 9.3 Risks

| Risk | Mitigation |
|---|---|
| Product grid becomes card soup | Cards are limited to product/service tiles, the cart panel, and overlays; section headers are text; no card inside a card. |
| Phone cart sheet hides the catalog | Sheet is one tap from the cart bar, max 82%, scrollable; catalog remains behind the scrim. |
| Long Indonesian part names in a 2-column tile or 340 px cart | 2-line clamp on tiles; cart line ellipsis + full name in the full ticket; test top-20 names. |
| 340 px cart panel squeezes steppers | 48 dp steppers remain; unit price moves below the name; test 768 and 1024. |
| `@rn-primitives` Expo 58 incompatibility | Spike first; fallback to owned overlay wrappers; ADR-0003. |
| 3-column grid at ≥1200 causes uneven rows | Last row may be short; grid-auto-rows keeps height; data-driven. |
| Stacked web records slow down desktop users | Only below 768; table remains at ≥768. |
| Status rail color-only confusion | Rail always paired with a text label; color is secondary. |
| NativeWind becomes necessary later | ADR keeps the door open; component APIs do not depend on styling internals. |

---

## 10. Founder decisions (2026-11-30)

The founder reviewed v2 and approved:

1. **Shell:** **five tabs** — Beranda, Pesanan, **Jual (center)**, Stok, Lainnya. **Beranda** holds the summary and the menus that do not fit; the tablet rail carries all menus. Mechanic sees four tabs (no Jual).
2. **Phone cart:** product cards first, **cart bar 68 dp + bottom sheet** (max 82%) with editable lines and totals.
3. **Tablet/web layout:** product cards left / cart panel right at **≥768 dp**; web sidebar **248 px**. 600–767 dp keeps rail + product grid + cart bar/sheet.
4. **Component stack:** run the **NativeWind/Reusables spike first**; if it passes Expo 58/RN 0.88, adopt it; otherwise use the ADR-0003 Option B fallback. No dependency is installed in this phase.

These decisions supersede the open questions in the v1 draft. The next implementation brief starts with the spike; production code follows only after the spike result and a new brief.
