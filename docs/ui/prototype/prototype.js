/**
 * Static prototype controller. No product code, no network, no persistence.
 * It only selects which mock screen and viewport width is visible so the same
 * markup can be reviewed at phone, tablet, and web sizes.
 */

const params = new URLSearchParams(window.location.search);
const screens = Array.from(document.querySelectorAll(".screen"));
const device = document.getElementById("device");
const screenSelect = document.getElementById("screen-select");
const widthSelect = document.getElementById("width-select");
const orientationSelect = document.getElementById("orientation-select");
const orientationLabel = document.getElementById("orientation-label");
const themeToggle = document.getElementById("theme-toggle");
const frameSelect = document.getElementById("frame-select");
const captureLink = document.getElementById("capture-link");
const metaTitle = document.getElementById("meta-title");
const metaDesc = document.getElementById("meta-desc");
const metaSize = document.getElementById("meta-size");

const PHONE_WIDTHS = [360, 390, 412];
const TABLET_WIDTHS = [600, 768, 1024];
const WEB_WIDTHS = [320, 390, 768, 1024, 1440];
const PHONE_HEIGHTS = { 360: 800, 390: 844, 412: 915 };
const TABLET_HEIGHTS = { 600: 960, 768: 1024, 1024: 1366 };
const WEB_HEIGHTS = { 320: 800, 390: 844, 768: 900, 1024: 900, 1440: 900 };

const state = {
  screen: params.get("screen") || "jual",
  width: Number(params.get("w") || 0),
  theme: params.get("theme") === "dark" ? "dark" : "light",
  frame: params.get("frame") === "light" ? "light" : "dark",
  orientation: params.get("orientation") === "landscape" ? "landscape" : "portrait",
  capture: params.get("chrome") === "0",
};

function screenKind(screen) {
  return screen.dataset.kind === "web" ? "web" : "phone";
}

function widthOptionsFor(screen) {
  return screenKind(screen) === "web" ? WEB_WIDTHS : [...PHONE_WIDTHS, ...TABLET_WIDTHS];
}

function defaultWidthFor(screen) {
  return screenKind(screen) === "web" ? 1440 : 390;
}

function dimensions() {
  const kind = screenKind(document.querySelector(`[data-screen="${state.screen}"]`)) || "phone";
  if (kind === "web") {
    return { cssWidth: state.width, cssHeight: WEB_HEIGHTS[state.width] || 900, deviceKind: "web" };
  }
  const base = state.width;
  if (TABLET_WIDTHS.includes(base)) {
    const portraitHeight = TABLET_HEIGHTS[base];
    if (state.orientation === "landscape") {
      return { cssWidth: portraitHeight, cssHeight: base, deviceKind: "tablet" };
    }
    return { cssWidth: base, cssHeight: portraitHeight, deviceKind: "tablet" };
  }
  return { cssWidth: base, cssHeight: PHONE_HEIGHTS[base] || 844, deviceKind: "mobile" };
}

function syncUrl() {
  const next = new URLSearchParams();
  next.set("screen", state.screen);
  next.set("w", String(state.width));
  if (state.theme === "dark") next.set("theme", "dark");
  if (state.frame === "light") next.set("frame", "light");
  if (state.orientation === "landscape") next.set("orientation", "landscape");
  if (state.capture) next.set("chrome", "0");
  history.replaceState(null, "", `${location.pathname}?${next.toString()}`);
}

function render() {
  const active = document.querySelector(`[data-screen="${state.screen}"]`) || screens[0];
  state.screen = active.dataset.screen;
  screens.forEach((screen) => screen.classList.toggle("is-active", screen === active));

  const kind = screenKind(active);
  if (!widthOptionsFor(active).includes(state.width)) {
    state.width = defaultWidthFor(active);
  }
  if (kind === "web") {
    state.orientation = "portrait";
    orientationLabel.hidden = true;
  } else {
    orientationLabel.hidden = !TABLET_WIDTHS.includes(state.width);
  }

  const size = dimensions();
  device.dataset.kind = size.deviceKind;
  device.dataset.width = String(state.width);
  device.style.width = `${size.cssWidth}px`;
  device.style.height = `${size.cssHeight}px`;

  metaTitle.textContent = active.dataset.title || active.dataset.screen;
  metaDesc.textContent = active.dataset.desc || "";
  metaSize.textContent = `${size.cssWidth} × ${size.cssHeight}`;

  document.documentElement.dataset.theme = state.theme;
  document.documentElement.dataset.frame = state.frame;
  frameSelect.value = state.frame;
  themeToggle.setAttribute("aria-pressed", String(state.theme === "dark"));
  themeToggle.textContent = state.theme === "dark" ? "Mode terang" : "Mode gelap";
  document.body.classList.toggle("capture", state.capture);
  captureLink.textContent = state.capture ? "Keluar mode tangkap" : "Mode tangkap";
  orientationSelect.value = state.orientation;
  syncUrl();
}

function buildScreenOptions() {
  const groups = [
    { label: "Ponsel & tablet", kind: "phone" },
    { label: "Web", kind: "web" },
  ];
  screenSelect.replaceChildren();
  for (const group of groups) {
    const optgroup = document.createElement("optgroup");
    optgroup.label = group.label;
    for (const screen of screens) {
      if (screenKind(screen) !== group.kind) continue;
      const option = document.createElement("option");
      option.value = screen.dataset.screen;
      option.textContent = screen.dataset.title || screen.dataset.screen;
      optgroup.append(option);
    }
    screenSelect.append(optgroup);
  }
}

function buildWidthOptions() {
  const active = document.querySelector(`[data-screen="${state.screen}"]`);
  const options = widthOptionsFor(active);
  widthSelect.replaceChildren();
  for (const width of options) {
    const option = document.createElement("option");
    option.value = String(width);
    const kind = screenKind(active);
    if (kind === "web") option.textContent = `${width} px`;
    else if (TABLET_WIDTHS.includes(width)) option.textContent = `${width} dp tablet`;
    else option.textContent = `${width} dp`;
    widthSelect.append(option);
  }
  widthSelect.value = String(state.width);
}

screenSelect.addEventListener("change", () => {
  state.screen = screenSelect.value;
  state.width = defaultWidthFor(screenSelect.value);
  buildWidthOptions();
  render();
});
widthSelect.addEventListener("change", () => {
  state.width = Number(widthSelect.value);
  if (!TABLET_WIDTHS.includes(state.width)) state.orientation = "portrait";
  render();
});
orientationSelect.addEventListener("change", () => {
  state.orientation = orientationSelect.value;
  render();
});
frameSelect.addEventListener("change", () => {
  state.frame = frameSelect.value;
  render();
});
themeToggle.addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  render();
});
captureLink.addEventListener("click", () => {
  state.capture = !state.capture;
  render();
});

document.addEventListener("click", (event) => {
  const search = event.target.closest(".search");
  if (search && !event.target.closest("input")) {
    search.querySelector("input")?.focus();
  }
  const target = event.target.closest("[data-go]");
  if (!target) return;
  event.preventDefault();
  const next = target.getAttribute("data-go");
  if (!next) return;
  state.screen = next;
  state.width = defaultWidthFor(next);
  buildScreenOptions();
  buildWidthOptions();
  render();
});

const TAB_ITEMS = [
  { id: "beranda", label: "Beranda", icon: "i-home" },
  { id: "pesanan", label: "Pesanan", icon: "i-list" },
  { id: "stok", label: "Stok", icon: "i-box" },
  { id: "lainnya", label: "Lainnya", icon: "i-menu" },
];

const RAIL_ITEMS = [
  { id: "beranda", label: "Beranda", icon: "i-home", go: "beranda" },
  { id: "pesanan", label: "Pesanan", icon: "i-list", go: "pesanan" },
  { id: "jual", label: "Jual", icon: "i-cart", go: "jual", primary: true },
  { id: "stok", label: "Stok", icon: "i-box", go: "stok" },
  { id: "pelanggan", label: "Pelanggan", icon: "i-users" },
  { id: "kendaraan", label: "Kendaraan", icon: "i-car" },
  { id: "laporan", label: "Laporan", icon: "i-chart" },
  { id: "pengaturan", label: "Pengaturan", icon: "i-settings" },
  { id: "audit", label: "Log audit", icon: "i-shield" },
  { id: "pengguna", label: "Pengguna", icon: "i-users" },
  { id: "outlet", label: "Outlet", icon: "i-store" },
  { id: "lainnya", label: "Lainnya", icon: "i-menu", go: "lainnya" },
];

function isSaleScreen(id) {
  return id === "jual" || id.startsWith("jual-");
}

function tabMarkup(item, currentId) {
  const current = currentId === item.id ? ' aria-current="page"' : "";
  return `<a class="tab" href="#"${current}><svg><use href="#${item.icon}"/></svg><span>${item.label}</span></a>`;
}

function renderNavigation() {
  for (const screen of screens) {
    const id = screen.dataset.screen;
    const sale = isSaleScreen(id);
    const tabbar = screen.querySelector('[data-nav="tabs"]');
    if (tabbar) {
      tabbar.innerHTML =
        tabMarkup(TAB_ITEMS[0], id) +
        tabMarkup(TAB_ITEMS[1], id) +
        `<button class="tab tab--primary" type="button" data-go="jual"${sale ? ' aria-current="page"' : ""} aria-label="Jual — transaksi baru"><svg><use href="#i-cart"/></svg><span>Jual</span></button>` +
        tabMarkup(TAB_ITEMS[2], id) +
        tabMarkup(TAB_ITEMS[3], id);
    }
    const rail = screen.querySelector('[data-nav="rail"]');
    if (rail) {
      rail.innerHTML =
        `<div class="rail-nav__brand" aria-hidden="true">MJ</div>` +
        RAIL_ITEMS.map((item) => {
          const current =
            (item.id === "jual" && sale) || item.id === id
              ? ' aria-current="page"'
              : "";
          const go = item.go ? ` data-go="${item.go}"` : "";
          const cls = item.primary ? "rail-item rail-item--primary" : "rail-item";
          return `<a class="${cls}" href="#"${go}${current}><svg class="icon"><use href="#${item.icon}"/></svg><span>${item.label}</span></a>`;
        }).join("");
    }
  }
}

renderNavigation();
buildScreenOptions();
state.width = Number(params.get("w") || defaultWidthFor(state.screen));
buildWidthOptions();
render();
