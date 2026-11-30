/**
 * Prototype verification (dev-only, not product code).
 *
 * Preconditions:
 *   python3 -m http.server 8791 -d docs/ui/prototype
 * Run from the repository root:
 *   node docs/ui/prototype/verify.mjs
 *
 * It writes screenshots + metrics/contrast JSON into docs/ui/prototype/shots.
 * Requires the repository's @playwright/test installation; no new dependency.
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.PROTO_URL || "http://127.0.0.1:8791";
const OUT = "docs/ui/prototype/shots";
fs.mkdirSync(OUT, { recursive: true });

const cases = [
  ["beranda", 360, "portrait", 360, 800, "phone-360"],
  ["beranda", 390, "portrait", 390, 844, "phone-390"],
  ["beranda", 600, "portrait", 600, 960, "tablet-600p"],
  ["beranda", 768, "portrait", 768, 1024, "tablet-768p"],
  ["beranda", 1024, "landscape", 1366, 1024, "tablet-1366l"],
  ["jual", 360, "portrait", 360, 800, "phone-360"],
  ["jual", 390, "portrait", 390, 844, "phone-390"],
  ["jual", 412, "portrait", 412, 915, "phone-412"],
  ["jual", 600, "portrait", 600, 960, "tablet-600p"],
  ["jual", 768, "portrait", 768, 1024, "tablet-768p"],
  ["jual", 600, "landscape", 960, 600, "tablet-960l"],
  ["jual", 768, "landscape", 1024, 768, "tablet-1024l"],
  ["jual", 1024, "portrait", 1024, 1366, "tablet-1024p"],
  ["jual", 1024, "landscape", 1366, 1024, "tablet-1366l"],
  ["jual-sheet", 390, "portrait", 390, 844, "phone-390"],
  ["jual-sheet", 360, "portrait", 360, 800, "phone-360"],
  ["jual-offline", 390, "portrait", 390, 844, "phone-390"],
  ["jual-offline", 768, "portrait", 768, 1024, "tablet-768p"],
  ["jual-kosong", 390, "portrait", 390, 844, "phone-390"],
  ["jual-kosong", 768, "portrait", 768, 1024, "tablet-768p"],
  ["jual-memuat", 390, "portrait", 390, 844, "phone-390"],
  ["jual-galat", 390, "portrait", 390, 844, "phone-390"],
  ["keranjang", 390, "portrait", 390, 844, "phone-390"],
  ["bayar", 360, "portrait", 360, 800, "phone-360"],
  ["bayar", 390, "portrait", 390, 844, "phone-390"],
  ["bayar", 412, "portrait", 412, 915, "phone-412"],
  ["struk", 390, "portrait", 390, 844, "phone-390"],
  ["struk-gagal", 390, "portrait", 390, 844, "phone-390"],
  ["pesanan", 360, "portrait", 360, 800, "phone-360"],
  ["pesanan", 390, "portrait", 390, 844, "phone-390"],
  ["pesanan", 768, "portrait", 768, 1024, "tablet-768p"],
  ["konflik", 390, "portrait", 390, 844, "phone-390"],
  ["stok", 360, "portrait", 360, 800, "phone-360"],
  ["stok", 390, "portrait", 390, 844, "phone-390"],
  ["stok", 768, "portrait", 768, 1024, "tablet-768p"],
  ["lainnya", 390, "portrait", 390, 844, "phone-390"],
  ["masuk", 360, "portrait", 360, 800, "phone-360"],
  ["kunci", 390, "portrait", 390, 844, "phone-390"],
  ["web-login", 320, "portrait", 320, 800, "web-320"],
  ["web-login", 768, "portrait", 768, 900, "web-768"],
  ["web-login", 1440, "portrait", 1440, 900, "web-1440"],
  ["web-pesanan", 320, "portrait", 320, 800, "web-320"],
  ["web-pesanan", 390, "portrait", 390, 844, "web-390"],
  ["web-pesanan", 768, "portrait", 768, 900, "web-768"],
  ["web-pesanan", 1024, "portrait", 1024, 900, "web-1024"],
  ["web-pesanan", 1440, "portrait", 1440, 900, "web-1440"],
  ["web-detail", 320, "portrait", 320, 800, "web-320"],
  ["web-detail", 768, "portrait", 768, 900, "web-768"],
  ["web-detail", 1024, "portrait", 1024, 900, "web-1024"],
  ["web-detail", 1440, "portrait", 1440, 900, "web-1440"],
  ["web-form", 320, "portrait", 320, 800, "web-320"],
  ["web-form", 768, "portrait", 768, 900, "web-768"],
  ["web-form", 1440, "portrait", 1440, 900, "web-1440"],
  ["web-laporan", 320, "portrait", 320, 800, "web-320"],
  ["web-laporan", 768, "portrait", 768, 900, "web-768"],
  ["web-laporan", 1440, "portrait", 1440, 900, "web-1440"],
  ["web-stok", 320, "portrait", 320, 800, "web-320"],
  ["web-stok", 768, "portrait", 768, 900, "web-768"],
  ["web-stok", 1440, "portrait", 1440, 900, "web-1440"],
];

const contrastPairs = [
  ["header title", ".app-header__title strong", ".app-header"],
  ["header meta", ".app-header__title span", ".app-header"],
  ["product name", ".product-card__name", ".product-card"],
  ["product meta", ".product-card__meta", ".product-card"],
  ["cart line", ".cart-line__name", ".cart-line"],
  ["cart panel total", ".cart-panel__totals .total-row--grand", ".cart-panel__totals .total-row--grand"],
  ["cart sheet total", ".cart-sheet__totals .total-row--grand", ".cart-sheet__totals .total-row--grand"],
  ["cart bar caption", ".phone-cartbar__text span", ".phone-cartbar"],
  ["cart bar total", ".phone-cartbar__text strong", ".phone-cartbar"],
  ["pay hero value", ".pay-hero__value", ".pay-hero"],
  ["pay hero change", ".pay-hero__change strong", ".pay-hero"],
  ["receipt hero total", ".receipt-hero__total", ".receipt-hero"],
  ["receipt hero meta", ".receipt-hero__meta", ".receipt-hero"],
  ["ops stat", ".ops-stat strong", ".ops-stat"],
  ["ops hero", ".ops-stat:first-child strong", ".ops-stat:first-child"],
  ["primary button", ".btn", ".btn"],
  ["warning badge", ".badge--warning", ".badge--warning"],
  ["danger badge", ".badge--danger", ".badge--danger"],
  ["success badge", ".badge--success", ".badge--success"],
  ["table header", ".web-table th", ".web-table th"],
  ["table cell", ".web-table td", ".web-table td"],
  ["muted table", ".web-table .muted", ".web-table td"],
  ["nav item", ".webbar__nav a", ".webbar__nav a"],
];

function contrastFunction(pairs) {
  const parse = (value) => {
    const match = value.match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const [r, g, b, a] = match[1].split(",").map((part) => parseFloat(part.trim()));
    return { r, g, b, a: a === undefined ? 1 : a };
  };
  const luminance = ({ r, g, b }) => {
    const channel = (value) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const ratio = (fg, bg) => {
    const a = parse(fg);
    const b = parse(bg);
    if (!a || !b) return null;
    const first = luminance(a);
    const second = luminance(b);
    return Math.round(((Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)) * 100) / 100;
  };
  const output = [];
  const root = document.querySelector(".screen.is-active") || document;
  for (const [name, fgSelector, bgSelector] of pairs) {
    const fgElement = root.querySelector(fgSelector);
    const bgElement = root.querySelector(bgSelector);
    if (!fgElement || !bgElement) continue;
    const fg = getComputedStyle(fgElement).color;
    let bg = getComputedStyle(bgElement).backgroundColor;
    let parent = bgElement;
    while (parent && (bg === "rgba(0, 0, 0, 0)" || bg === "transparent")) {
      parent = parent.parentElement;
      if (!parent) break;
      bg = getComputedStyle(parent).backgroundColor;
    }
    output.push({ name, fg, bg, ratio: ratio(fg, bg) });
  }
  return output;
}

function measureFunctions() {
  const visible = (element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  };
  const device = document.getElementById("device");
  const minimumTarget = device.dataset.kind === "web" ? 44 : 48;
  const smallTargets = [];
  for (const element of document.querySelectorAll('button, a[href], input, select, textarea, [role="radio"], [role="tab"]')) {
    if (!visible(element)) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width < minimumTarget || rect.height < minimumTarget) {
      smallTargets.push({
        tag: element.tagName.toLowerCase(),
        cls: typeof element.className === "string" ? element.className.slice(0, 60) : "",
        w: Math.round(rect.width),
        h: Math.round(rect.height),
        text: (element.textContent || "").trim().slice(0, 30),
      });
    }
  }
  const clippedRegions = [];
  for (const element of document.querySelectorAll(".product-grid, .cart-panel__lines, .cart-sheet__lines")) {
    if (!visible(element)) continue;
    const style = getComputedStyle(element);
    if (element.scrollHeight > element.clientHeight + 1 && style.overflowY === "hidden") {
      clippedRegions.push({
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      });
    }
  }
  const chartBars = [...document.querySelectorAll(".chart__col")]
    .map((column) => {
      const bar = column.querySelector(".chart__bar");
      const value = Number(column.dataset.value);
      if (!bar || !value) return null;
      return { value, height: bar.getBoundingClientRect().height };
    })
    .filter(Boolean);
  const chartRatios = chartBars.map((entry) => entry.height / entry.value);
  const chartSpread =
    chartRatios.length > 1
      ? Math.max(...chartRatios) / Math.min(...chartRatios)
      : null;
  const overflowers = [];
  for (const element of document.querySelectorAll("*")) {
    if (!visible(element)) continue;
    const rect = element.getBoundingClientRect();
    if (rect.right > window.innerWidth + 1) {
      const style = getComputedStyle(element);
      if (style.position === "fixed" || style.position === "absolute") continue;
      overflowers.push({
        tag: element.tagName.toLowerCase(),
        cls: typeof element.className === "string" ? element.className.slice(0, 50) : "",
        right: Math.round(rect.right),
      });
    }
  }
  return {
    minimumTarget,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    innerWidth: window.innerWidth,
    deviceWidth: Math.round(device.getBoundingClientRect().width),
    deviceScrollWidth: device.scrollWidth,
    smallTargets: smallTargets.slice(0, 8),
    smallTargetCount: smallTargets.length,
    clippedRegions,
    clippedRegionCount: clippedRegions.length,
    chartSpread,
    overflowers: overflowers.slice(0, 6),
    overflowCount: overflowers.length,
    active: document.querySelector(".screen.is-active")?.dataset.screen,
  };
}

const browser = await chromium.launch();
const results = [];
for (const [screen, width, orientation, viewportWidth, viewportHeight, label] of cases) {
  const page = await browser.newPage({
    viewport: { width: viewportWidth, height: viewportHeight },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const url = `${BASE}/index.html?screen=${screen}&w=${width}&orientation=${orientation}&chrome=0`;
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(100);
  const metrics = await page.evaluate(measureFunctions);
  await page.screenshot({ path: path.join(OUT, `${screen}-${label}.png`) });
  results.push({ screen, label, url, errors, ...metrics });
  await page.close();
}

const contrast = [];
for (const [screen, width, theme, label] of [
  ["jual", 390, "light", "jual-phone-390"],
  ["jual", 390, "dark", "jual-phone-390-dark"],
  ["jual", 768, "light", "jual-tablet-768p"],
  ["jual-sheet", 390, "light", "jual-sheet-phone-390"],
  ["jual-kosong", 390, "light", "jual-kosong-phone-390"],
  ["pesanan", 390, "dark", "pesanan-phone-390-dark"],
  ["web-pesanan", 1440, "light", "web-pesanan-web-1440"],
  ["web-pesanan", 1440, "dark", "web-pesanan-web-1440-dark"],
  ["struk", 390, "dark", "struk-phone-390-dark"],
  ["bayar", 390, "light", "bayar-phone-390"],
  ["struk", 390, "light", "struk-phone-390"],
]) {
  const height = width >= 1024 ? 900 : width === 768 ? 1024 : width === 390 ? 844 : 900;
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  await page.goto(`${BASE}/index.html?screen=${screen}&w=${width}&theme=${theme}&chrome=0`, {
    waitUntil: "networkidle",
  });
  await page.evaluate(() => document.fonts.ready);
  const pairs = await page.evaluate(contrastFunction, contrastPairs);
  await page.screenshot({ path: path.join(OUT, `${label}.png`) });
  contrast.push({ screen, theme, pairs });
  await page.close();
}
await browser.close();

fs.writeFileSync(path.join(OUT, "metrics.json"), JSON.stringify(results, null, 2));
fs.writeFileSync(path.join(OUT, "contrast.json"), JSON.stringify(contrast, null, 2));

const flagged = results.filter(
  (result) =>
    result.errors.length > 0 ||
    result.docScrollWidth > result.innerWidth + 1 ||
    result.smallTargetCount > 0 ||
    result.overflowCount > 0 ||
    result.clippedRegionCount > 0 ||
    (result.chartSpread !== null && result.chartSpread > 1.15),
);
console.log(`cases=${results.length} flagged=${flagged.length}`);
for (const result of flagged) {
  console.log(
    JSON.stringify(
      {
        screen: result.screen,
        label: result.label,
        errors: result.errors,
        document: [result.docScrollWidth, result.innerWidth],
        smallTargets: result.smallTargets,
        overflowers: result.overflowers,
        clippedRegions: result.clippedRegions,
        chartSpread: result.chartSpread,
      },
      null,
      1,
    ),
  );
}
for (const entry of contrast) {
  const minimum = Math.min(...entry.pairs.map((pair) => pair.ratio).filter((value) => typeof value === "number"));
  console.log(`contrast ${entry.screen} ${entry.theme}: min=${minimum}`);
}
