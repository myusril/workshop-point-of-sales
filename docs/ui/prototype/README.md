# Meja POS — static prototype

High-fidelity, **non-production** screens for the cross-platform POS redesign. This directory is design evidence, not application code: no API calls, no database, no dependency install, no real data.

- Direction and screen specs: [`../cross-platform-redesign.md`](../cross-platform-redesign.md)
- Research and competitor sources: [`../research/cross-platform-pos-redesign-2026-11-30.md`](../research/cross-platform-pos-redesign-2026-11-30.md)
- Component/icon ADR: [`../../adr/0003-mobile-component-framework.md`](../../adr/0003-mobile-component-framework.md)
- Verification: [`VERIFICATION.md`](VERIFICATION.md)
- Implementation brief (approved direction, not code): [`IMPLEMENTATION-BRIEF.md`](IMPLEMENTATION-BRIEF.md)

## View

```sh
# run from the repository root
python3 -m http.server 8791 -d docs/ui/prototype
# open http://127.0.0.1:8791/index.html
```

The toolbar selects:
- **Frame** — `Petrol` (v5 proposal) or `Terang` (pre-v5 approved baseline).

- **Layar** — the mock screen (phone/tablet or web).
- **Lebar** — 360/390/412 dp phone, 600/768/1024 dp tablet, 320/390/768/1024/1440 px web.
- **Orientasi** — tablet portrait/landscape (the long side becomes the CSS width in landscape).
- **Mode gelap** — light/dark tokens.
- **Mode tangkap** — hides the review chrome and fits the frame to the viewport.

A single frame can be opened directly, e.g.:

```
http://127.0.0.1:8791/index.html?screen=bayar&w=390&chrome=0
http://127.0.0.1:8791/index.html?screen=jual&w=768&orientation=portrait&chrome=0
http://127.0.0.1:8791/index.html?screen=web-pesanan&w=1440&theme=dark&chrome=0
```

## Shell

Phone: **five tabs** — Beranda, Pesanan, Jual (center), Stok, Lainnya. Beranda holds the summary, action list, and the menu grid for destinations beyond five tabs. Tablet: the rail carries all menus.

## Screens

| Group | Screens |
|---|---|
| Phone | `beranda` (summary + actions + overflow menus), `jual` (product card grid + cart bar), `jual-sheet` (cart bottom sheet), `jual-offline`, `jual-kosong`, `jual-memuat`, `jual-galat`, `keranjang`, `bayar`, `struk`, `struk-gagal`, `pesanan`, `konflik`, `stok`, `lainnya`, `masuk`, `kunci` |
| Tablet | `beranda` + the same phone screens at 600/768/1024; the rail carries all menus; `jual` is rail + product cards + right cart panel at ≥768, and rail + product cards + cart bar/sheet at 600–767. |
| Web | `web-login`, `web-pesanan`, `web-detail`, `web-form`, `web-laporan`, `web-stok` |

## Files

| File | Purpose |
|---|---|
| `index.html` | All mock screens and the inline SVG icon sprite. |
| `styles.css` | Token CSS, components, container-query responsive layouts. |
| `prototype.js` | Screen/width/orientation/theme controller. |
| `verify.mjs` | Playwright capture + overflow/target/contrast check. Dev-only. |
| `fonts/` | Inter 400/500/600, IBM Plex Mono 400 (OFL-1.1); license texts included. |
| `shots/` | PNG evidence, `metrics.json`, `contrast.json`. |

## Data and assets

- All names, plates, phone fragments, products, prices, and totals are synthetic. “Budi Santoso”, “B 1842 KRT”, `0812-••••-3421`, and `budi@example.com`-style values are invented for the mock.
- No competitor logo, screenshot, illustration, copy string, or brand asset is used. Competitor research is cited in the research document; the screens are original.
- Fonts are bundled under the SIL Open Font License 1.1; notices are in `fonts/OFL-Inter.txt` and `fonts/OFL-IBM-Plex-Mono.txt`.

## Limits

- Static mock; not the app. It does not prove production behavior.
- No real Android device, TalkBack session, or 80 mm printer. TalkBack and 80 mm are **NOT VERIFIED** and out of scope.
- No usability study; the prototype is the stimulus for a later review.
- The current product audit is source-based with prior `docs/STATUS.md` evidence; this session did not take new captures of the running product.
