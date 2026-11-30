# Prototype verification

**Date:** 2026-11-30
**Surface:** static prototype in `docs/ui/prototype/`, not the production app.
**Tool:** Playwright 1.65.1, Chromium, `deviceScaleFactor: 1`, macOS arm64.
**Scope:** 59 screen × width configurations plus 11 light/dark contrast captures.

## How to reproduce

```sh
python3 -m http.server 8791 -d docs/ui/prototype
# in a second terminal, from the repository root:
node docs/ui/prototype/verify.mjs
```

Outputs:

- `shots/<screen>-<device>.png` — viewport captures.
- `shots/metrics.json` — per-case overflow, console-error, and touch-target measurements.
- `shots/contrast.json` — computed foreground/background pairs and ratios.
- Console summary: `cases=59 flagged=0`.

## Result summary

| Check | Result |
|---|---|
| Console/page errors | **0** across 59 cases. |
| Page-level horizontal overflow (`documentElement.scrollWidth > innerWidth`) | **0** across 59 cases; every case reports equal widths. |
| Visible interactive targets below the platform floor | **0** in the measured set: 48×48 on phone/tablet frames, 44×44 on web frames (buttons, links, inputs, selects, textareas, `role="radio"`, `role="tab"`). |
| Screens captured | 59 configurations; 63 unique PNGs (11 contrast captures, 7 overlap with the main set), including Beranda, product-card grid, cart sheet, loading, catalog error, and dark receipt states. |
| Contrast, light theme | Minimum measured text pair **4.84:1** (disabled cart-bar caption; all other measured text ≥5.55:1); primary button **6.1:1**; warning badge **6.65:1**; danger badge **6.37:1**; success badge **6.59:1**. |
| Contrast, dark theme | Minimum measured text pair **5.76:1**; primary button **10.79:1**; warning badge **9.26:1**; danger badge **8.01:1**; success badge **9.4:1**. |
| Dark-mode captures | Jual phone, Pesanan phone, Transaksi web, Struk phone; receipt paper remains `#FFFFFF` with `#111111` ink. |
| Vertical reachability | 0 clipped product/cart regions (`scrollHeight > clientHeight` with `overflow-y: hidden`); the product grid expands and the cart line regions scroll where needed. |
| Chart encoding | Bar heights are proportional to `data-value`; the height/value ratio spread is ≤ 1.15 on the report. |
| Navigation shell | Rendered 5 tabs (Beranda, Pesanan, Jual center, Stok, Lainnya); Jual is a 56 dp raised center action; Beranda holds the summary/action/menu grid; tablet rail shows all menus. No 3/4-tab bar remains in the rendered shell. |

The target measurement is a CSS-pixel bounding-box check on visible controls at initial load: 48×48 for phone/tablet, 44×44 for web. It does not prove every scrolled element, nor keyboard/TalkBack behavior.

## Widths reviewed

| Class | Widths | Captures |
|---|---|---|
| Phone | 360, 390, 412 dp | Beranda, Jual, Jual cart sheet, offline, empty, loading, error, cart, payment, receipt, receipt failure, orders, conflict, stock, settings, login, lock. |
| Tablet | 600×960 portrait; 960×600 landscape; 768×1024 portrait; 1024×768 landscape; 1024×1366 portrait; 1366×1024 landscape | Jual at all six; Beranda at 600/768/1024; orders/stock at 768/1024 representative. |
| Web | 320, 390, 768, 1024, 1440 px | Login, Transaksi list, detail, form, Laporan, Stok. |

All six tablet orientations are committed for Jual; the same container queries drive orders/stock at the captured 768/1024 sizes.

## Contrast method

Computed styles were read from rendered elements, then relative luminance and the WCAG contrast ratio were calculated in the page. Pairs include header title/meta, product card name/meta, cart line, cart total, phone cart-bar caption/total, pay hero value/change, receipt hero total/meta, ops stat, primary button, warning/danger/success badges, table header/cell/muted text, and sidebar nav.

The lowest measured pair is the disabled cart-bar caption at **4.84:1** (light); muted metadata is 5.55:1, and the dark minimum is 5.76:1. All are above the 4.5:1 body-text threshold. The `border.strong` control boundary is `#7C8A83` on white (≈3.6:1) and passes the 3:1 non-text threshold; dark `#667873` on `#171D1F` is recorded in `tokens.json` as the control boundary.

## Long-content result (v6 gate follow-up)

- 12-digit `Rp 999.999.999.999` in the payment hero at 360/390: single line (328/358 px against 328/358 px content), keypad ends at 710/697 px and the fixed action bar starts at 727/767 px — no overlap.
- Web ops strip at 768/1024/320: 2×2 below 1200 and 1-column below 480; 12-digit value 333/327/266 px against 365/359/298 px cells, no clip or page overflow.
- Beranda summary at 360/768 and report summary at 320/1024: 1-column below 480, 2×2 below 1200; 12-digit values fit (298/297 and 168/199 px against 326/325 and 298/359 px cells).
- `pay-hero__value` is nowrap and `clamp(28px, 8.5vw, 34px)`; the v6 gate's initial FAIL on long content is addressed and the focused re-check passed (DesignV6Gate, 2026-11-30).

## What was not verified

- **Real device / TalkBack:** no Android device was connected in this session; TalkBack is out of scope by founder decision. No screen-reader claim.
- **80 mm printing:** out of scope; no hardware and no claim. The 58 mm/32-column paper preview is a static mock.
- **Real app rendering:** this verifies the static prototype only. The current product screens were audited from source and prior `docs/STATUS.md` evidence; no new current-state device capture was taken.
- **Animation / reduced motion:** the prototype has only a skeleton shimmer; the production motion contract is specified but not rendered.
- **Real data:** all names, plates, phone fragments, prices, and totals are synthetic.
- **Static mock interaction:** tab/radio arrow-key behavior, focus trapping, and live-region announcements are production implementation details; the prototype demonstrates visual states, not full keyboard semantics.
- **Usability:** no user session; this is a heuristic/design review, not a usability test.

## Screenshot index

```
shots/jual-phone-360.png
shots/jual-phone-390.png
shots/jual-phone-412.png
shots/jual-tablet-600p.png
shots/jual-tablet-768p.png
shots/jual-tablet-960l.png
shots/jual-tablet-1024l.png
shots/jual-tablet-1024p.png
shots/jual-tablet-1366l.png
shots/jual-offline-phone-390.png
shots/jual-offline-tablet-768p.png
shots/jual-kosong-phone-390.png
shots/jual-kosong-tablet-768p.png
shots/jual-sheet-phone-360.png
shots/jual-sheet-phone-390.png
shots/jual-memuat-phone-390.png
shots/jual-galat-phone-390.png
shots/beranda-phone-360.png
shots/beranda-phone-390.png
shots/beranda-tablet-600p.png
shots/beranda-tablet-768p.png
shots/beranda-tablet-1366l.png
shots/keranjang-phone-390.png
shots/bayar-phone-360.png
shots/bayar-phone-390.png
shots/bayar-phone-412.png
shots/struk-phone-390.png
shots/struk-gagal-phone-390.png
shots/pesanan-phone-360.png
shots/pesanan-phone-390.png
shots/pesanan-tablet-768p.png
shots/konflik-phone-390.png
shots/stok-phone-360.png
shots/stok-phone-390.png
shots/stok-tablet-768p.png
shots/lainnya-phone-390.png
shots/masuk-phone-360.png
shots/kunci-phone-390.png
shots/web-login-web-320.png
shots/web-login-web-768.png
shots/web-login-web-1440.png
shots/web-pesanan-web-320.png
shots/web-pesanan-web-390.png
shots/web-pesanan-web-768.png
shots/web-pesanan-web-1024.png
shots/web-pesanan-web-1440.png
shots/web-detail-web-320.png
shots/web-detail-web-768.png
shots/web-detail-web-1024.png
shots/web-detail-web-1440.png
shots/web-form-web-320.png
shots/web-form-web-768.png
shots/web-form-web-1440.png
shots/web-laporan-web-320.png
shots/web-laporan-web-768.png
shots/web-laporan-web-1440.png
shots/web-stok-web-320.png
shots/web-stok-web-768.png
shots/web-stok-web-1440.png
shots/jual-phone-390-dark.png
shots/pesanan-phone-390-dark.png
shots/web-pesanan-web-1440-dark.png
shots/struk-phone-390-dark.png
```

## Honest reading

The evidence supports: **the prototype does not overflow at the reviewed widths, its measured controls are at least 48×48 on phone/tablet and 44×44 on web, its measured text contrast passes 4.5:1 in light and dark, and it renders without console errors.** It does **not** support: production correctness, real-device ergonomics, TalkBack behavior, 80 mm printing, or usability.
