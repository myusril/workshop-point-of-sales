# UI library compliance

Executable contract for WP8. Every visual and interactive primitive comes from the pinned
official library source. App-specific compositions live outside `components/ui` and are built
only from library primitives.

## Pinned sources

- **Web:** shadcn/ui registry style `new-york-v4`, base
  `https://ui.shadcn.com/r/styles/new-york-v4/`, fetched 2026-12-07. The shadcn CLI version
  `4.24.1` is reference only; no CLI runs at build or runtime.
- **Mobile:** gluestack-ui v5, repository `https://github.com/gluestack/gluestack-ui`, commit
  `c6ccabec01e8053e4e259cfdf599c9121777c14b`, component root
  `apps/starter-kit-expo/components/ui`, `@gluestack-ui/core@5.0.16`,
  `@gluestack-ui/utils@5.0.6`.

Source files are vendored. Upstream hashes are SHA-256 of the pinned upstream content; local
hashes are SHA-256 of the committed file bytes. The guard verifies both.

## Web inventory

- Runtime dependencies for the primitives: `radix-ui@1.8.3`, `cmdk@1.1.1`,
  `tw-animate-css@1.4.0` (build-time CSS), `class-variance-authority`, `lucide-react`,
  `clsx`, `tailwind-merge`.
- Vendored components: `alert`, `alert-dialog`, `avatar`, `badge`, `breadcrumb`,
  `button`, `card`, `checkbox`, `command`, `dialog`, `dropdown-menu`, `input`,
  `label`, `pagination`, `popover`, `select`, `separator`, `sheet`, `sidebar`,
  `skeleton`, `table`, `tabs`, `textarea`, `tooltip`, plus `hooks/use-mobile.ts`.
- Not vendored: `form` (no web react-hook-form), `chart` (no Recharts), `collapsible`
  (the pinned sidebar does not import it), and components with no current use.

### Web adaptations

1. `@/registry/new-york-v4/ui/X` becomes `@/components/ui/X`; the hook becomes
   `@/hooks/use-mobile`.
2. `cn` from package `cn` becomes `@/lib/utils`.
3. Prettier formatting only otherwise.
4. `table.tsx`: `Table` forwards `aria-label` to the scroll container, which gets
   `role="region"` and `tabIndex={0}`; `TableHead` defaults `scope="col"`;
   `TableCaption` defaults to `sr-only`.
5. App compositions localize English affordances at the call site (sidebar trigger and rail,
   dialog close, pagination labels). Official source is not edited for labels.
6. Lint-safe source adaptations required by the repository's React rules: the sidebar menu
   skeleton uses a deterministic placeholder width instead of `Math.random` during render, and
   `hooks/use-mobile.ts` reads the media query through `useSyncExternalStore` instead of
   calling `setState` synchronously inside an effect. Behavior is unchanged.
7. `CardTitle` renders an `h3` so converted panels keep their heading semantics (tagged
   `a11y-defaults`); the official classes and `data-slot` are unchanged.
8. Focus management adaptations (tagged `a11y-defaults`): `DialogShell` remembers the last
   focused control outside the dialog and restores it on close; the pinned sidebar's mobile
   Sheet restores focus to the header `SidebarTrigger` because it has no `SheetTrigger`;
   `ConfirmActionDialog` uses `AlertDialogTrigger` and `AlertDialogCancel asChild` so Radix
   has trigger/cancel focus targets; `InventoryTabs` renders one `forceMount`
   `TabsContent` per route value so every trigger's `aria-controls` resolves. Settings routes
   have no in-page Tabs; the sidebar Pengaturan group is their only navigation.

### Web app compositions

`DialogShell` (official Dialog), `StatusAlert` (official Alert), `ConfirmActionDialog`
(official AlertDialog), `CursorPagination` (official Pagination), `UserMenu` (Avatar +
DropdownMenu), `TeamSwitcher` (SidebarMenuButton/Button + DropdownMenu; the trigger tile uses the
store `Building2` icon with trailing `ChevronsUpDown`, and the popup opens `side="right"` at
`align="start"` on desktop and `side="bottom"` in the mobile Sheet, both `sideOffset={4}` and
`w-(--radix-dropdown-menu-trigger-width)`; each outlet is a `DropdownMenuCheckboxItem` with a
store icon, the outlet name, muted code, and the single checked indicator), `InventoryTabs` (Tabs),
`AppShell` (Sidebar composition), `PageHeader` (shared title/description/action alignment;
actions stack below the title until `lg`), `IndexListCard`/`IndexListBody` (one Card per index
list: filter toolbar, divider, table or empty state, and pagination inside the same card), and
`IndexFilterBar` (auto-apply toolbar: one `form[role="search"]` at the top of that card,
persistent field labels, 40 px controls, a top-aligned flex field row that fills every row
with the date pair as one unit and keeps labels/controls on one baseline, search as a wider
flex item, and only an inline ghost Reset). Selecting,
checking, or entering a valid date navigates immediately; text search waits 350 ms or Enter.
Changes use `router.replace` without a full reload and reset `cursor`; Reset clears filters and
cursor while keeping required scope params (stock view). Reports take their outlet scope from the
sidebar's active outlet only: the toolbar has no outlet selector, and legacy `?outletId=` URLs
redirect to the clean URL. The toolbar exposes
`aria-busy` while the URL transition is pending. Composed of `FilterField`, `FilterSearchField`,
`FilterSelectField`, `FilterDatePair`, and `FilterCheckboxField`; `FilterActions` was removed
with the Apply button. Used by transactions, customers, inventory, purchasing, and reports; no
page-local filter grid, footer action row, apply/submit button, or separate filter Card
remains. `StatCard`/`StatGrid` (shared metric tiles and
responsive grid), `TableAction` (text + icon ghost row action). `/pos` uses a POS variant of
`AppShell`: `PosShell` renders an ink 56 px topbar at 390/768 and 64 px from `lg` (compact
brand mark + POS `h1` at 390, full brand from 640, outlet switcher, date from `lg`, desktop cart
indicator, user menu, secondary Backoffice link) and a mobile menu Sheet without the
backoffice Sidebar, breadcrumb, PageHeader, or demo banner; the single catalogue search lives in
the catalogue header beside the Sparepart/Jasa tabs, not in the topbar. The workspace
composes `CataloguePanel`/catalogue cards, `OrderPanel` (the paper service ticket with numbered
customer/vehicle/work/details sections, the ticket-only `CustomerVehiclePicker` inline
list, line-detail dialog, always-visible transaction discount/odometer/notes, sticky totals and
Bayar), and `PosWorkspaceProvider` for the single search/tab/cart state. Below `lg` the bottom
`Keranjang · n item · total` bar opens the same ticket in a Sheet; there is no duplicate mobile
cart button in the topbar. `CustomerVehiclePicker` is ticket-only: the former `popover`/`inline`
variants had no remaining caller and were removed. It renders inline results and exposes no
dialog, popover, or overlay for customer/vehicle selection. These are app
compositions built from the pinned primitives; no new `components/ui` file, runtime dependency,
or reference-template asset was added. Index
pages keep one rhythm:
`PageHeader` → optional stat grids → one `IndexListCard` containing `IndexFilterBar` → table or
empty state → pagination. Report pages place the same toolbar inside the primary report card;
summary cards stay separate. `/reports/stock` and `/reports/revenue` use a 16 px filter/body
inset with full-bleed tables (flattened table frames) so headings and table text align with the
filter labels; daily-sales, void-log, mechanic-workload, and aging keep the shared 12 px toolbar
inset. `/reports/stock`
adds an attached segmented `Stok saat ini`/`Pergerakan` control in the card header with a filled
active state. The toolbar is the only source of filter-field layout; pages
compose fields and never their own form, apply action, or filter card. `FilterSelectField` raises the pinned trigger to the
shared 40 px control height with the call-site class `data-[size=default]:h-10`; the vendored
`select.tsx` source is unchanged. Tables retain the
official `Table` scroll container (`role="region"`, keyboard-focusable, `overflow-x-auto`);
page containers are `min-w-0` so only the table scrolls at 390.

`/dashboard` is the Workshop Ledger board: one visible `h1`, the active outlet and date, then a
single 12-column ledger grid (one column at 390, two at 768/1024, twelve at 1440). At 1440 the
ink `TodayHero` occupies 8/12 beside the 4/12 `AttentionRail`; `MoneyFlowCard` and `ActivityCard`
occupy the left 8/12 while `PayablesAgingCard` and `LowStockCard` stack in the right 4/12. At
768/1024 the hero, attention, money flow, and activity span both columns, then payables and
low stock pair (Owner/Admin) or low stock spans the row (Cashier). DOM order is hero → attention
→ money flow → activity → payables → low stock; the 1440 right-rail placement is CSS-only, so
tab order never jumps to payables before money/activity. At 1440 payables/low stock share one
4/12 rail container spanning both left rows (`flex flex-col gap-6`), so their inter-card gap is
24 px; the cards are `self-start` and do not stretch into internal blank space. Cards are built from
the pinned Card/Button/Badge/Table primitives and the existing daily-sales, revenue, aging,
stock, and mechanic-workload services. `MoneyFlowCard` uses the dependency-free
`SalesTrendChart` inline SVG (`role="img"`, `<title>`/`<desc>`, visually hidden per-day summary)
and compact composition rows with no chart library. Owner/Admin always render both the
“Metode pembayaran” and “Jenis baris” subsections; an empty side keeps its heading plus a calm
empty line, so the composition structure is stable on sparse data. `MechanicWorkCard` and the mechanic hero
expose only line/quantity workload, never `Rp`. Empty/error states are explicit; the
`Perlu perhatian` rail shows only real low-stock/overdue-payables exceptions or one neutral line.
E2E asserts the 8/4 hero pair, filled 2-column rows, 1/2/2 left tracks, no `StatCard` row, no
horizontal overflow at 390/768/1024/1440 light/dark, and the live hero/report link. No new
`components/ui` file or runtime dependency was added.
Light primary/default buttons use `--primary: 28 90% 32%` with white
`--primary-foreground` (browser-computed 6.08:1 at rest, 4.95:1 on the `primary/90` hover
surface); `--ring`, `--sidebar-primary`, and `--sidebar-ring` use the same copper-amber.
Dark-theme primary tokens are unchanged.

### Reference-only design input

The Dreamspos `food-pos/html/template/pos.html` template was consulted for POS information architecture and visual layout only, including the WP12 workspace redesign and the WP22 Workshop Ledger ticket rhythm. The `index.html` dashboard was consulted for compact header/KPI rhythm only. Both are structure-only references. No HTML, CSS, JavaScript, Bootstrap, images, or other template assets were copied or added as dependencies; `/pos` is composed only from the pinned shadcn/ui primitives and project tokens.

## Mobile inventory

Twenty-one official files from the pinned commit: the existing `box` (index + styles),
`button`, `gluestack-ui-provider`, `hstack` (index + styles), `input`, `text` (index + styles),
and `vstack` (index + styles), plus `spinner`, `pressable`, `card` (index + styles), `badge`,
`alert`, `alert-dialog`, `divider`, `icon`, and `toast`. No new npm package is required.

### Mobile adaptations

1. Prettier formatting.
2. ESLint `consistent-type-imports` fixes (type-only, no runtime change).
3. `toast/index.tsx` uses `shadow-sm` instead of the absent `shadow-soft-4` token.
4. `card/index.web.tsx` is not vendored (Android-only app).
5. `gluestack-ui-provider` keeps `Appearance.setColorScheme`, `OverlayProvider`, and
   `ToastProvider`.
6. `spinner/index.tsx` may import `ActivityIndicator` internally because it is library source.
7. TypeScript 5.9 / React Native 0.88 compatibility, with no user-visible behavior change:
   `spinner` and `toast` narrow the NativeWind `styled` component types because the
   `ActivityIndicator` and animated `View` prop unions exceed the compiler's representable
   size; `badge` maps the icon color through the `color` prop instead of the internal
   `classNameColor` key; `alert-dialog` omits the `opacity` initial value that `ZoomIn`
   (reanimated 4.7.1) does not animate.

### Mobile app compositions

`Screen` (SafeAreaView/ScrollView + `Divider` footer), `LoadingState` (`Spinner`),
`ErrorState` (`Alert` + retry `Button`), `EmptyState` (`Card`), and `StatusBadge`
(`Badge` + `BadgeText`). `TransactionRow` wraps `Card` in the official `Pressable`; the
new-transaction save confirmation uses `AlertDialog`; payment success uses
`useToast`/`Toast`/`ToastTitle`.

## Infrastructure exceptions

These are layout, navigation, or semantic primitives, not visual controls.

- **Web:** semantic `<form>`, `<nav>`, `<main>`, `<aside>`, `<header>`, `<section>`,
  `<ul>/<ol>/<li>`, `<table>` inside official `Table`, external/download `<a>`, Next
  `Link`, hidden `<input type="hidden">`, and the `ShareBar` CSS data-visualization.
- **Mobile:** `SafeAreaView`, `ScrollView`, `FlatList`, `RefreshControl`,
  `KeyboardAvoidingView`, `Linking`, `AppState`, `useColorScheme`, Expo Router
  navigation, `StatusBar`, `Platform`, `PermissionsAndroid`, `Appearance` in the
  provider.

## Guard

```sh
node scripts/ui-library-guard.mjs             # check the repository
node scripts/ui-library-guard.mjs --self-test # positive/negative fixtures
node scripts/ui-library-guard.mjs --print-hashes
```

The guard scans web JSX outside `components/ui` for raw `<button>`, `<select>`,
`<textarea>`, `<dialog>`, and visible `<input>`; scans mobile app/feature code for value
imports of banned React Native controls; and verifies every `components/ui` file against this
manifest (path, upstream pin, upstream hash, local hash, adaptations). `guardExceptions` is
empty; there is no inline bypass.

### Known residuals

- The pinned sidebar Sheet renders an `sr-only` `SheetTitle` with the English text
  "Sidebar". It is not user-visible; localizing it would edit official source.
- The official pagination defaults are English; `CursorPagination` passes localized labels
  and accessible names at usage.

## Manifest

```json ui-library-manifest
{
  "schemaVersion": 1,
  "sources": {
    "shadcn": {
      "registryStyle": "new-york-v4",
      "registryBase": "https://ui.shadcn.com/r/styles/new-york-v4/",
      "cliReference": "4.24.1",
      "fetched": "2026-12-07"
    },
    "gluestack": {
      "repository": "https://github.com/gluestack/gluestack-ui",
      "commit": "c6ccabec01e8053e4e259cfdf599c9121777c14b",
      "componentRoot": "apps/starter-kit-expo/components/ui",
      "core": "@gluestack-ui/core@5.0.16",
      "utils": "@gluestack-ui/utils@5.0.6"
    }
  },
  "web": [
    {
      "path": "apps/web/src/components/ui/alert.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/alert.json",
      "upstreamSha256": "8603aa31723fa49f829ed60a7d9d4abed195ff8b11ebb41343fb72c741f1e58f",
      "localSha256": "394ef4cda1abcbb1f9c3e8b3c66587e8c1579dd5c5f4b2b850bfd8b43b172f2b",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/alert-dialog.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/alert-dialog.json",
      "upstreamSha256": "68c315716059c2b2cae1b090ad0756bcf864d30fd78d0f679cb8b5113f0837fd",
      "localSha256": "597df0ac4281ea317cc6ccb653c5626d78bb5b756fe3d63351d590dbc956fb08",
      "adaptations": ["import-paths", "cn-helper", "prettier", "height-parity"]
    },
    {
      "path": "apps/web/src/components/ui/avatar.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/avatar.json",
      "upstreamSha256": "1bf43faa3ff4aff3c2fca9f71a8af5a620ff463c47682e2f5362bf25ffc2cea5",
      "localSha256": "8e3c7fcafdfd8bf10f7dba80efe939c544422405540175d77519d79ef2817fa3",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/badge.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/badge.json",
      "upstreamSha256": "3731e0316d0f5f76a70e7547be307ec62c5c9121eabadbb2f4556ae75d543cee",
      "localSha256": "34c000745be520413d59e76543039ccfe2a62f9daeea5b0e1b4c398fc651f688",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/breadcrumb.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/breadcrumb.json",
      "upstreamSha256": "a9fab46149973eb40a6d440270a9a8767a47128fc47b7f0c26e21d700f959892",
      "localSha256": "2741cc31098d398ee6b8d99e4f52cd9f7eef0807d6c01692209020f7b0847dd4",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/button.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/button.json",
      "upstreamSha256": "7bd33448ef1b2898d6c575606190c0da21a063c8c7e4bd65d74e5ecc582c6241",
      "localSha256": "f797edbc463333d7558173c13b8a7b227f95ccb22d8dcaad373eca298b125ec4",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/card.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/card.json",
      "upstreamSha256": "37948c3f974cd6d8732e817546387eea44ea470b2b5660af036d83f07564f94e",
      "localSha256": "c0969ab004fda3cd992403c45dce1f423ab6ccc7c5a5911e173f92f01828b0d6",
      "adaptations": ["import-paths", "cn-helper", "prettier", "a11y-defaults"]
    },
    {
      "path": "apps/web/src/components/ui/checkbox.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/checkbox.json",
      "upstreamSha256": "b6ecea6cfb93a82508236e8805428c93b30a60dd805322c7f4db5061525a3d30",
      "localSha256": "dfbd424515658551f2f8f1f1dc9f457ed50ec488968b20cc52f77f25a3dcaf51",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/command.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/command.json",
      "upstreamSha256": "fb09d7434fad2fa043a9f5d90e2a8f86e95cb194589adad2fdd3bc052ff7aa61",
      "localSha256": "260a1de4d241636c9de367c7d00ebfcc4880235cba7d0ca503f95e668665b67a",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/dialog.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/dialog.json",
      "upstreamSha256": "23ff1ef4929ed50e85daf56cf4245da48a399971703f0a8bb7ffa527dd15202f",
      "localSha256": "55d44ff784af38cd41aaf2f4b9ddd7d489125aa564ec627fe0aca5c1f4ed6b9d",
      "adaptations": ["import-paths", "cn-helper", "prettier", "height-parity"]
    },
    {
      "path": "apps/web/src/components/ui/dropdown-menu.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/dropdown-menu.json",
      "upstreamSha256": "62b16d6d91bd7ba6f6297332fc2133dad6da5dee818d777116b9bd1f6b23b97b",
      "localSha256": "08b678e30510c75df2867ea7c3744c25767ac9292b4d87c287ba88b7c9c974b3",
      "adaptations": ["import-paths", "cn-helper", "prettier", "height-parity"]
    },
    {
      "path": "apps/web/src/components/ui/input.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/input.json",
      "upstreamSha256": "87f88e15dfda8281256ca9ccadd4329cb1666977f097dd9e3eaaff7fbb4c32f5",
      "localSha256": "cddd2a11d7f939de117ab2b47070c0bf044683d0ea0c1e40d0c5082b90d8d85b",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/label.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/label.json",
      "upstreamSha256": "4cf86ead6b2bcec24f05bbb34e51945469c41942026a00c92e27b5e8cb42201d",
      "localSha256": "ad6478b1bc0b7e0c14c9de96604f8663c712ffc70457686649bf4ec35ec5a5c2",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/pagination.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/pagination.json",
      "upstreamSha256": "679eae4ea91ceb3ee4664ca473aa7430186af8568d7d4f5182534f36aca5be88",
      "localSha256": "2d0f8a71c3092d8a58a3c1fd856d07fa84806ebe7d537efcec98461d6bd7f2f5",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/popover.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/popover.json",
      "upstreamSha256": "a1017cb196f9b511d71a21e4d447cab970127a01da60037e34a4886ee8e9a993",
      "localSha256": "d98ace7b9133332655e27291c2e0c12fef9fd49dbc6f2d23d24bef262a69b1c6",
      "adaptations": ["import-paths", "cn-helper", "prettier", "height-parity"]
    },
    {
      "path": "apps/web/src/components/ui/select.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/select.json",
      "upstreamSha256": "1483a11458872cd62d9ae125a5b14d65bd27c478f904877260148c96ab3a9fa0",
      "localSha256": "41455b58588e7f273821377e09c0ba7e6be2644e83dce9385166915b2a01f205",
      "adaptations": ["import-paths", "cn-helper", "prettier", "height-parity"]
    },
    {
      "path": "apps/web/src/components/ui/separator.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/separator.json",
      "upstreamSha256": "41688fb485057c1e6a9936916a9c52536f57840d689cb8c684d9bb7a6cc2823e",
      "localSha256": "342987b24f535cd27920f8f31f52dd193e918c48590c7e406e26f432bd1a747c",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/sheet.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/sheet.json",
      "upstreamSha256": "330cc631ee430ae0f894f1ef753d18007b47ac38041822fcd1f399677c124aed",
      "localSha256": "19e7d0b12014d3a85644c0d20b79b51cba7965e32e0ad15909d4420f0c3ff8b9",
      "adaptations": ["import-paths", "cn-helper", "prettier", "height-parity"]
    },
    {
      "path": "apps/web/src/components/ui/sidebar.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/sidebar.json",
      "upstreamSha256": "3eccf52b851910254705f4ff37db44f16a090d3b9c1f53d1ce97c1f3b6897643",
      "localSha256": "32bec17acf84a68ef99b26c1c40565aeadf164f171e5164d50a6fe00e253d79d",
      "adaptations": ["import-paths", "cn-helper", "prettier", "a11y-defaults"]
    },
    {
      "path": "apps/web/src/components/ui/skeleton.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/skeleton.json",
      "upstreamSha256": "b76b8c92ea0fea5d7454bcf54caf46bd22d1d7097bb33add50980bd9efb7134a",
      "localSha256": "e3bd46b60fec62fbe72b7c9a22da75206d507d70700e976fb45778be250d0822",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/table.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/table.json",
      "upstreamSha256": "09bf3d94557db8949ad1840723fa3039cf4f5adf60d576dc3c3295da36c92c51",
      "localSha256": "e493ebbc1e4c81ad5340e04a74397879e23e0be5b0a692d5c529e6e29fb9e032",
      "adaptations": ["import-paths", "cn-helper", "prettier", "table-a11y"]
    },
    {
      "path": "apps/web/src/components/ui/tabs.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/tabs.json",
      "upstreamSha256": "507a200d3e823ccc164567bffaa25c9cf81cf04319b5b5e63f42a326da90e4a9",
      "localSha256": "82d086e91fe080dded33ac160fe2857620d39b33d27e3d0ab9ac99f07c494775",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/textarea.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/textarea.json",
      "upstreamSha256": "62ba7cfc29b12843c47668e244c54b7bea6da6b62202f941cf662704f660f48e",
      "localSha256": "c87dcda9cf319543d47b42ebd3d63ee8c98e14711169205a79add6520d45df53",
      "adaptations": ["import-paths", "cn-helper", "prettier"]
    },
    {
      "path": "apps/web/src/components/ui/tooltip.tsx",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/tooltip.json",
      "upstreamSha256": "ffbcc89cc88ba5d0a18789c6556be81bf709850c3b27c961ab62a3da6f7e3cf4",
      "localSha256": "1eed7b9288d1d3409d43792df8a66fde452378c54f6b0e184b1ab05a43ebe460",
      "adaptations": ["import-paths", "cn-helper", "prettier", "height-parity"]
    },
    {
      "path": "apps/web/src/hooks/use-mobile.ts",
      "upstream": "https://ui.shadcn.com/r/styles/new-york-v4/use-mobile.json",
      "upstreamSha256": "d3346c87893649701e9e2705cbfde8c98c4a49a07f5adc206ce4a42304b82fd4",
      "localSha256": "b37cbea87dedb1021628f3546ecc79c1e2510feefd513da8ee1eec9056eb99a6",
      "adaptations": ["prettier"]
    }
  ],
  "mobile": [
    {
      "path": "apps/mobile/src/components/ui/box/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/box/index.tsx",
      "upstreamSha256": "dff7169718cb919e441947da1a17399a9afbcc01648cdd1b885dc1674da8140a",
      "localSha256": "ca2fde1ce9730a15bbf214f1f5b1ed01c4599d2015a1280ab66ddeb20fb22f09",
      "adaptations": ["prettier", "type-only-imports"]
    },
    {
      "path": "apps/mobile/src/components/ui/box/styles.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/box/styles.tsx",
      "upstreamSha256": "f5fc64cc8f2aba841db37498ab031c875810212437635e9c26b05dcf3d390811",
      "localSha256": "22072c44776826b5eb04ce49e02d43624fe71ccf336d351765ba8fb2fc4c5847",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/button/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/button/index.tsx",
      "upstreamSha256": "4eeb080604ce40bbee60bc053e4a095d5b3afcf020822fd45552f6b8b789f0f7",
      "localSha256": "7d5f8e22171b5c6e9460558d3a5433dc417f2879110be786ade1e03a59596ecb",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/gluestack-ui-provider/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/gluestack-ui-provider/index.tsx",
      "upstreamSha256": "50c2ddbf374b51ed808e75c0affac9e97e0add16811c69489d7085ac3f16ce9a",
      "localSha256": "53153abb2a2c9f47d9c5007a300eea86869b0a896419b556e9cd214ebe7ea2a1",
      "adaptations": ["prettier", "type-only-imports"]
    },
    {
      "path": "apps/mobile/src/components/ui/hstack/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/hstack/index.tsx",
      "upstreamSha256": "d81465f59e172b31cceafffd87c17bcf3ae9c737b22e5db24f5bda294a1c1e25",
      "localSha256": "f15fc914e96789cf97bc6cd33a7bb3b55d031b8d7ca7cecfac8fdb71b06638d2",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/hstack/styles.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/hstack/styles.tsx",
      "upstreamSha256": "f592fcacabaca34ce3e4adca23cf7a01622250941485a08757074a71f84fdb4c",
      "localSha256": "ff85d2127dc87fa61896318465f2562295b405620d6fbfa496a98938da6c1cd8",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/input/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/input/index.tsx",
      "upstreamSha256": "b89acd2dcc2ddd30365f9de3b0df60df3bfc263561587b61aa3b51d482e7a145",
      "localSha256": "feb08d408d856e575e7104add4338b7a4199d1cddb9ec68fe7bbf241e3d4593a",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/text/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/text/index.tsx",
      "upstreamSha256": "9c2a2c6511771e62dfafde3a691c7b0cf0d67ccf4c7e5480fc0389f63768e4b3",
      "localSha256": "6ed8c1738cad63fc123aeab8843bb4fd0e7b3f5f13b4474b26058034b27cca2e",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/text/styles.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/text/styles.tsx",
      "upstreamSha256": "1158d645db43655d056eef3f53dfe8b7bf7da81376688eb03882eca870915746",
      "localSha256": "abae0dd11e33dcba5166c5a9070355ed918ce9ec519bd6936585aad73ab9bc89",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/vstack/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/vstack/index.tsx",
      "upstreamSha256": "ac4e6edff26151ab2b7491588b6febcaa82c8336bd91f7e45d55c28defd62aae",
      "localSha256": "694b3866caa96a4a5fbe053adbf351940d52d873532dca82d8d32e0a69f31126",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/vstack/styles.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/vstack/styles.tsx",
      "upstreamSha256": "97b9f8d3766f77b5ca2de7a48f404e20c96fac4b5b7c98f085cd72c45b578cb7",
      "localSha256": "7a2426691a8db406d5b404543ecc4cd18da9e44d4e59b7f680f9107059c14b0d",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/spinner/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/spinner/index.tsx",
      "upstreamSha256": "e42b956528b415c77bff22df1a203294fdb2d407f42292ae07ad0925693a9bf4",
      "localSha256": "07426a5d67949c70b647d8209fa367936cb9b1a21b9b8da31f1ff8c9fdf01187",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/pressable/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/pressable/index.tsx",
      "upstreamSha256": "2c5e092ba9481b6341ea053e4e50d1282c77bf5b9888e80dee0b85d1b1b0de2e",
      "localSha256": "c47805f7e2676f0f1b1a139665d0cd91da7ed25d61120c8e86ae2d44e3331d53",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/card/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/card/index.tsx",
      "upstreamSha256": "bf8d14374b2399b97fe9bb547f3b6cea2af9437fbea2e120b5c375732e1c667e",
      "localSha256": "ce35a441940c99a608531387f31de5f9b9fbdd024a5d9c61bf3cbf2c8c2195bf",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/card/styles.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/card/styles.tsx",
      "upstreamSha256": "353c9bbfb7d822a812ce2b632f547ca833eadb65095d398aff9e1d9526729773",
      "localSha256": "6c97616b7555f9eb0257bd4d5274b0dca3b6ab754a8e4bc2c6f31f905c5f02ca",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/badge/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/badge/index.tsx",
      "upstreamSha256": "7cf0ceecb64d111dce04527b1726ae5dfec37cc84434086db10563126c46db3b",
      "localSha256": "eb0c527436f6339167789ecdf044f2dbd8d9468dd45b5e23af0bbc194cbb3ed0",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/alert/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/alert/index.tsx",
      "upstreamSha256": "fb8a588d5aaa410d371bc21a9294ebe98671033e27ac9fd275b1a3fafa6b7208",
      "localSha256": "1f24a969810cffce53cf11c6b4faca600ce6210a9d1554987951136919dd6ddd",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/alert-dialog/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/alert-dialog/index.tsx",
      "upstreamSha256": "2bb83b0c16188b9fa31232d7972821e0952ef7b137f179ba014b3e7218dac42e",
      "localSha256": "32e9328a1dd5617041f3f079cbd502f05180b7e690671ef4a8be2785d230ee92",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/divider/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/divider/index.tsx",
      "upstreamSha256": "0ca5e284d7e7f5a07fa23bc92552a0b5ed82059e02546343668a370e73237524",
      "localSha256": "f3452f577617c711d401e11bd6127598c95af2fd4a9f9e7b9dd2ff928e948205",
      "adaptations": ["prettier"]
    },
    {
      "path": "apps/mobile/src/components/ui/icon/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/icon/index.tsx",
      "upstreamSha256": "502efdbfa0adb306dc3d1390b80e0dd6646468e75323faf4c9d12d4d56303e90",
      "localSha256": "bd0ce78d73a59a248440b9001d182ffd2ee25fc1f10d981bce424a2d033520ee",
      "adaptations": ["prettier", "type-only-imports"]
    },
    {
      "path": "apps/mobile/src/components/ui/toast/index.tsx",
      "upstream": "https://raw.githubusercontent.com/gluestack/gluestack-ui/c6ccabec01e8053e4e259cfdf599c9121777c14b/apps/starter-kit-expo/components/ui/toast/index.tsx",
      "upstreamSha256": "2f84a867995be2ae09df3f71e81234e9ebbcfcac8d97d9f0ef17fd9822232bce",
      "localSha256": "90ae611bf5a01eb19914d8e1d2577da9dba7e30bbcdf27055a880069ee1994c7",
      "adaptations": ["prettier", "toast-shadow-token"]
    }
  ],
  "guardExceptions": []
}
```
