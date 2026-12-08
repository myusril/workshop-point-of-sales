# unDraw illustration sources — mobile

Downloaded 2026-12-08 from the live unDraw catalogue for the Workshop POS web UI and mirrored
byte-for-byte into the mobile app. Mobile runtime uses only the generated inline `SvgXml` strings
in `src/components/app/illustration-assets.ts`; there is no runtime fetch, CDN, Metro SVG loader,
or asset-pack redistribution.

Mirror: every file below is byte-identical to `apps/web/public/illustrations/<file>` and keeps the
same vendored SHA-256. The mobile copies exist as source/provenance records for the generator
`scripts/generate-mobile-illustrations.mjs`; the generator embeds them at build-write time.

## Assets

| Local file                   | unDraw title  | Source page                                       | CDN URL                                                    | Downloaded file          | Original SHA-256                                                   | Vendored SHA-256                                                   | Modification          |
| ---------------------------- | ------------- | ------------------------------------------------- | ---------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ | --------------------- |
| `login-workshop.svg`         | Car repair    | https://undraw.co/illustration/car-repair_wski    | https://cdn.undraw.co/illustrations/car-repair_wski.svg    | `car-repair_wski.svg`    | `106785c2851516e73ed5e4c40a3ee9a3ec6478cdadf5b84ca01ccc264762f6b5` | `8dae2facf1fd8416b5fcb22807d66bed39d71404457bc2bb6adff1150ac5e1ef` | Palette recolour only |
| `dashboard-welcome.svg`      | Welcome       | https://undraw.co/illustration/welcome_nk8k       | https://cdn.undraw.co/illustrations/welcome_nk8k.svg       | `welcome_nk8k.svg`       | `233d3a94db3ad698492e96053ce0f1bc0e09f375f3a9a2a59c19f9a2ded5ba8a` | `76a81de43a9b101a8b554a6e8f644485da88444ba64ab20223690427e73f8151` | Palette recolour only |
| `empty-no-data.svg`          | No data       | https://undraw.co/illustration/no-data_ig65       | https://cdn.undraw.co/illustrations/no-data_ig65.svg       | `no-data_ig65.svg`       | `6c7ae5ae3ae67c850e8caf4bc84e75c301a51a5002d7a1d6ecdd4a29d618425c` | `3fa151e6ae0f8c7b69bc8cb42d52c92ecaf3ee6a06cc1da8b53ccc8cb6ed272c` | Palette recolour only |
| `no-results-search.svg`      | The search    | https://undraw.co/illustration/the-search_cjxa    | https://cdn.undraw.co/illustrations/the-search_cjxa.svg    | `the-search_cjxa.svg`    | `873d06d97c174ef196e407521b60c0eac6b3e34f42f644c4cea650a8ee16f0d0` | `ae3b8c44c6424252e092ac8f00e5ac60664ac29a32bbee71ad8e699584d5835d` | Palette recolour only |
| `empty-cart.svg`             | Empty cart    | https://undraw.co/illustration/empty-cart_574u    | https://cdn.undraw.co/illustrations/empty-cart_574u.svg    | `empty-cart_574u.svg`    | `c71852633e7ed1750042052724b7a465c77978699b73deb4fc1b2c2853505180` | `d995f8e07fbb91dddf7dbf6aa7801e9a771285aacead6f8c09eeafe6ace0c8f7` | Palette recolour only |
| `no-outlet-store.svg`        | Business shop | https://undraw.co/illustration/business-shop_b4su | https://cdn.undraw.co/illustrations/business-shop_b4su.svg | `business-shop_b4su.svg` | `e9bc7aaeb7db49f6361dc71d4af469a22b80b6de282df636b62173b923daf2ed` | `185096a62f7fa7acfcade021c1d5c02ac415b1f78ef631602fd659e71031a421` | Palette recolour only |
| `access-denied-security.svg` | Access denied | https://undraw.co/illustration/access-denied_krem | https://cdn.undraw.co/illustration/access-denied_krem.svg  | `access-denied_krem.svg` | `5f72ac908711618c4aed52f962712115597fbd0649cd5c6f8ed7279c2bad103c` | `ff3543727f41b6a35fff5ae577dcd67f37bfc1a3e7e3ea1e8edf27843514f97c` | Palette recolour only |
| `page-not-found.svg`         | Not found     | https://undraw.co/illustration/not-found_6bgl     | https://cdn.undraw.co/illustrations/not-found_6bgl.svg     | `not-found_6bgl.svg`     | `b0843ba477ecf6f7faf070e8653a535f3506017232d86c7e9289ed2c7fa4ef47` | `5aabb13de85ca5031effe8c7368035ae45e27f7ef7bade8ea9254dc6ae5f1791` | Palette recolour only |

The contract-listed `https://cdn.undraw.co/illustration/welcome_nk8k.svg` returned HTTP 404 on
2026-12-08. The URL above was re-resolved from the live page's `__NEXT_DATA__` index (HTTP 200) and
no other asset was substituted.

## Recolour

Shapes are unchanged; only these palette values were replaced:

| Original  | Vendored  |
| --------- | --------- |
| `#6c63ff` | `#d97706` |
| `#2f2e41` | `#64748b` |
| `#3f3d56` | `#64748b` |
| `#f2f2f2` | `#cbd5e1` |
| `#e6e6e6` | `#cbd5e1` |

No CSS filter, `currentColor`, embedded background, external `<image>`, `<script>`, or
`<foreignObject>` is used. Files were checked with `xmllint`; the generator re-rejects external
references before writing the inline XML module.

## Licence

unDraw License. Copyright 2026 Katerina Limpitsouni.

- Free for commercial and personal use; no attribution required.
- Do not compile the illustrations into a competing service or redistribute them as an asset pack.
- **No AI/ML training, fine-tuning, or dataset creation.**
- No external runtime fetch.

This record is informational; the canonical licence text is maintained in `THIRD_PARTY_NOTICES.md`.
