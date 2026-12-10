# Visual language — Workshop Ledger

The Workshop Ledger direction covers `/dashboard` and `/pos`. It is one visual world: work-ledger
paper, ink surfaces, ruled hairlines, amber index marks, Inter only, and tabular numerals. The
service ticket is the single expressive element; every other surface stays quiet.

This document records the implemented contract. It does not add a component library, font, icon
pack, image, or runtime dependency.

## 1. Surfaces and colour

Existing tokens are reused. Two paper tokens were added to `apps/web/src/app/globals.css`:

| Token                                  | Light         | Dark          | Use                                                    |
| -------------------------------------- | ------------- | ------------- | ------------------------------------------------------ |
| `--paper`                              | `40 30% 98%`  | `222 40% 9%`  | Ledger panels, catalogue cards, POS ticket             |
| `--paper-foreground`                   | `222 47% 11%` | `210 40% 98%` | Text on paper                                          |
| `--panel` / `--panel-foreground`       | unchanged     | unchanged     | Dashboard “Hari ini” hero and POS topbar               |
| `--primary`                            | `28 90% 32%`  | `38 95% 55%`  | Amber index marks, DRAF stamp, meters, primary actions |
| `--destructive` / `--destructive-text` | unchanged     | unchanged     | Low stock, void, error                                 |
| `--success`                            | unchanged     | unchanged     | Existing semantic success only                         |

Rules:

- Paper surfaces use `bg-paper`; ink surfaces use `bg-panel`.
- Borders are 1 px hairlines (`border`, `divide-y`). No thick frames.
- Shadows are not used on cards. Overlays (Sheet, Dialog, Popover) keep their primitive shadow.
- No decorative gradients, glows, hazard stripes, checker plate, gears, stock photography, or
  template assets.
- State colour is semantic only. A low-stock meter turns destructive; a normal meter is amber.
  There are no rainbow badges.

## 2. Typography

- Inter Variable only (`--font-sans`); no second family and no external font request.
- Sentence case for labels, headings, and buttons. The only uppercase text is the `DRAF` stamp,
  which is required by the ticket metaphor.
- Scale:
  - Hero money: 44 px at 390, 48 px at 640+, 56 px at 1440 (`text-[2.75rem] sm:text-5xl xl:text-[3.5rem]`).
  - Ticket total: 30 px (`text-3xl`).
  - Section/card headings: 16–20 px, 600 weight.
  - Body: 14/20; supporting text: 12/16, muted.
- Every amount, quantity, count, and date uses `tabular-nums`.
- Monospace is restricted to SKU, vehicle plate, invoice/draft/receipt numbers, and the `DRAF`
  stamp. Numbers that people compare use Inter tabular, not monospace.

## 3. Grid and rhythm

- `/dashboard` uses one CSS grid: 1 column below 768, 2 columns at 768/1024, 12 columns at 1440.
  The card gap is 24 px (`gap-6`).
- DOM order is always hero → attention → money flow → activity → payables → low stock; tab order
  follows it. At 1440 grid placement moves payables and low stock into the 4/12 right rail
  (rows 2 and 3) without reordering the DOM.
- At 1440 the hero spans 8/12 with attention at 4/12. “Arus uang” and “Aktivitas” occupy the left
  8/12; payables and stock sit in one right-rail container spanning rows 2–3, stacked with a
  fixed 24 px gap.
- At 768/1024 every row is filled: hero, attention, money flow, and activity span both columns;
  then the rail container holds payables + low stock side by side (Cashier: stock only).
- At 390 every card is one column. No horizontal page overflow.
- Right-rail cards are compact (`self-start`) inside the rail container: their content ends within
  the normal padding, payables→stock is exactly 24 px, and no card stretches into a blank area.
  Attention stays compact in row 1; its height is content-driven, not stretched. Left-column
  cards keep their row alignment.
- `/pos` is 8/12 catalogue plus a 400 px (`25rem`) ticket at `lg` and above. Below `lg` the
  catalogue is full width and the ticket opens as a Sheet from the bottom cart bar.
- Catalogue columns: 1 compact row below 640, 2 columns at 640–1023, 3 columns at 1024+.

## 4. Page rules

### Dashboard

- Exactly one `h1` (“Dasbor”). Header line: active outlet + date; no marketing copy or banner.
- One ink “Penjualan hari ini” hero with the amount, one ledger line `transaksi · rata-rata`, a
  7-day sparkline, and a “Laporan harian” link. No four-equal-KPI row.
- “Perlu perhatian” lists only real low-stock/overdue-payables exceptions. With none, it shows
  one calm neutral line.
- “Arus uang” combines the 7-day trend and payment/line composition in one surface, separated by
  a vertical hairline. Owner/Admin always see both composition subsections; an empty side keeps
  its heading and a calm empty line, so the structure does not shift between sparse and dense
  data. Cashier sees the trend only.
- “Aktivitas” is a ruled list of ticket rows (plate, customer, invoice/date, total, status), not a
  card per transaction.
- Owner/Admin see payables aging and low stock; Cashier sees stock but no payables/composition;
  Mechanic sees only non-financial workload and no `Rp` values.
- Empty and error states are explicit. No invented deltas, targets, or exceptions.

### POS

- Ink topbar 56 px from 390 and 64 px from `lg`: compact brand mark + POS `h1` at 390, full
  brand from 640, outlet switch and date from `lg`, desktop cart indicator, Backoffice, user menu.
  No search in the topbar. No second mobile cart control.
- Catalogue header: title, real item count, one 44–48 px search, segmented Sparepart/Jasa tabs.
- Catalogue cards: category icon, mono SKU for parts, two-line name, price, thin stock meter and
  availability for parts; “Jasa” and no meter for services. No initial-letter art, fake photos, or
  accent side bars. Add targets are at least 44 px.
- Order ticket: paper surface, header “Tiket servis” + `DRAF` + outlet, numbered sections:
  1. Pelanggan — inline search/results or selected customer with “Ganti pelanggan”.
  2. Kendaraan — Select disabled until a customer exists.
  3. Pekerjaan & part — ruled line rows with quantity stepper, price, line total, line detail, and
     add-labour action.
  4. Rincian — discount, discount reason when > 0, odometer, and notes always visible; no
     disclosure.
- Footer: dashed hairline, totals, 30 px total, full-width 48 px “Bayar”. The footer stays visible
  inside the ticket.
- Below `lg`, the primary cart trigger is the bottom bar `Keranjang · n item · total` (empty:
  `Keranjang · 0 item`, no dash); it opens the same ticket in a full-height Sheet. No
  customer/vehicle Dialog or Popover is used.

## 5. Prohibitions

- No Bootstrap or reference-template markup, CSS, JavaScript, fonts, images, or assets.
- No new runtime dependency, no new `components/ui/**` file, and no borrowed food-POS imagery.
- No raw `<button>`, `<input>`, `<select>`, `<textarea>`, or `<dialog>` outside the vendored
  primitives. Structural elements (`section`, `ol`, `li`, `form`, `nav`, `main`) remain allowed.
- No gradient, halo, hard-offset shadow, decorative full-colour state, or page-load animation.
- No ALL-CAPS labels, eyebrow labels, or marketing copy.
- No fake data: every number, exception, chart, and empty state comes from the existing services.

## 6. Verification

- `e2e/wp9-pos.spec.ts`, `e2e/wp15-dashboard-stats-primary-buttons.spec.ts`, and
  `e2e/wp22-workshop-ledger.spec.ts` assert the 8/4 hero pair, filled 2-column rows, 1/2/3
  catalogue columns, 400 px ticket, one search, numbered ticket sections, always-visible details,
  role variants, empty states, and no horizontal overflow at 390/768/1024/1440 in light/dark.
- Screenshots for Founder review are captured outside the repository; no binary asset is tracked.
