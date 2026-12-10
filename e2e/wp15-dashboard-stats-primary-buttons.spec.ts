import { expect, test, type Locator, type Page } from "@playwright/test";
import { authFile } from "./support/paths";
import { E2E_OUTLETS } from "./support/fixtures";
import { jakartaToday } from "./support/reports";
import { createLabourTransaction, switchOutlet } from "./support/transactions";

test.describe.configure({ timeout: 180_000 });

const LEDGER_GRID = "[data-slot='dashboard-ledger']";

async function setTheme(page: Page, theme: "light" | "dark"): Promise<void> {
  await page.addInitScript((selectedTheme) => {
    try {
      window.localStorage.setItem("workshop-pos-theme", selectedTheme);
    } catch {
      // localStorage may be unavailable before the document exists.
    }
  }, theme);
}

function displayMoney(value: string): string {
  const [integer = "0", fraction = ""] = value.split(".");
  const cents = fraction.replace(/0+$/, "");
  return `Rp ${new Intl.NumberFormat("id-ID").format(BigInt(integer))}${cents ? `,${cents}` : ""}`;
}

async function dailyRevenue(page: Page, outletId: string): Promise<string> {
  const today = jakartaToday();
  const response = await page.request.get(
    `/api/v1/reports/daily-sales?outletId=${outletId}&from=${today}&to=${today}`,
  );
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { data: { totals: { total: string } } };
  return body.data.totals.total;
}

async function outletId(page: Page, name: string): Promise<string> {
  const response = await page.request.get("/api/v1/me");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { data: { outlets: { id: string; name: string }[] } };
  const match = body.data.outlets.find((outlet) => outlet.name === name);
  expect(match).toBeTruthy();
  return match!.id;
}

async function expectDashboardHeader(page: Page, outletName: string): Promise<void> {
  const title = page.getByRole("heading", { level: 1, name: "Dasbor" });
  await expect(title).toHaveCount(1);
  await expect(title).toBeVisible();
  await expect(title).not.toHaveClass(/sr-only/);
  const titleBox = await title.boundingBox();
  expect(titleBox?.height ?? 0, "the dashboard h1 is visible").toBeGreaterThan(16);

  await expect(page.getByText(/\d{2} \w{3} \d{4}/).first()).toBeVisible();
  await expect(page.getByRole("main").getByText(`${outletName} ·`, { exact: false })).toBeVisible();
  await expect(page.locator("[data-slot='page-header']")).toHaveCount(0);
  await expect(page.locator("[data-slot='stat-grid']")).toHaveCount(0);
  await expect(page.locator("[data-slot='stat-card']")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Selamat datang/ })).toHaveCount(0);
}

async function ledgerGeometry(page: Page): Promise<{
  columns: number;
  heroWidth: number;
  attentionWidth: number;
  gridWidth: number;
  heroTop: number;
  attentionTop: number;
  moneyTop: number;
  payablesTop: number;
  activityTop: number;
  lowStockTop: number;
  moneyLeft: number;
  attentionLeft: number;
  rowFill: { width: number; content: number; count: number }[];
}> {
  return page.evaluate((selector) => {
    const grid = document.querySelector<HTMLElement>(selector);
    if (!grid) throw new Error("dashboard ledger grid missing");
    const rect = (slot: string) => {
      const node = document.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
      return node ? node.getBoundingClientRect() : null;
    };
    const hero = rect("dashboard-today");
    const attention = rect("dashboard-attention");
    const money = rect("dashboard-money-flow");
    const payables = rect("dashboard-payables-aging");
    const activity = rect("dashboard-activity");
    const lowStock = rect("dashboard-low-stock");
    if (!hero || !attention || !money || !activity) {
      throw new Error("ledger cards missing");
    }
    const gridRect = grid.getBoundingClientRect();
    const gap = Number.parseFloat(getComputedStyle(grid).gap) || 0;
    const rows = new Map<number, { width: number; count: number }>();
    for (const child of Array.from(grid.children) as HTMLElement[]) {
      if (child.getBoundingClientRect().width === 0) continue;
      const childRect = child.getBoundingClientRect();
      const key = Math.round(childRect.top);
      const current = rows.get(key) ?? { width: 0, count: 0 };
      rows.set(key, { width: current.width + childRect.width, count: current.count + 1 });
    }
    const leafRects = [hero, attention, money, activity, payables, lowStock].filter(
      (rect): rect is DOMRect => rect !== null,
    );
    return {
      columns: new Set(leafRects.map((rect) => Math.round(rect.left))).size,
      heroWidth: hero.width,
      attentionWidth: attention.width,
      gridWidth: gridRect.width,
      heroTop: hero.top,
      attentionTop: attention.top,
      moneyTop: money.top,
      payablesTop: payables?.top ?? -1,
      payablesBottom: payables?.bottom ?? -1,
      activityTop: activity.top,
      lowStockTop: lowStock?.top ?? -1,
      moneyLeft: money.left,
      attentionLeft: attention.left,
      rowFill: [...rows.values()].map((row) => ({
        width: row.width,
        count: row.count,
        content: row.width + gap * (row.count - 1),
      })),
    };
  }, LEDGER_GRID);
}

/** WCAG contrast of a control's text over its own background, composited on white. */
async function contrastRatio(locator: Locator): Promise<number> {
  return locator.evaluate((node) => {
    const rgba = (value: string) => {
      const match = value.match(/[\d.]+/g)?.map(Number) ?? [];
      if (match.length < 3) throw new Error(`Unparseable colour: ${value}`);
      return { r: match[0]!, g: match[1]!, b: match[2]!, a: match[3] ?? 1 };
    };
    const channel = (value: number) => {
      const normalized = value / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ({ r, g, b }: { r: number; g: number; b: number }) =>
      0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    const style = getComputedStyle(node);
    const foreground = rgba(style.color);
    const background = rgba(style.backgroundColor);
    const composite = {
      r: background.r * background.a + 255 * (1 - background.a),
      g: background.g * background.a + 255 * (1 - background.a),
      b: background.b * background.a + 255 * (1 - background.a),
    };
    const lighter = Math.max(luminance(foreground), luminance(composite));
    const darker = Math.min(luminance(foreground), luminance(composite));
    return (lighter + 0.05) / (darker + 0.05);
  });
}

test.describe("owner dashboard ledger", () => {
  test.use({ storageState: authFile("owner") });

  test("one ink hero, no four-KPI row, and 12/2/1-column geometry", async ({ page }) => {
    const today = jakartaToday();
    const outlet = await outletId(page, E2E_OUTLETS.jakarta.name);

    for (const width of [390, 768, 1024, 1440] as const) {
      for (const theme of ["light", "dark"] as const) {
        await page.setViewportSize({ width, height: 900 });
        await setTheme(page, theme);
        await page.goto("/dashboard");
        await page.waitForLoadState("networkidle");
        await expectDashboardHeader(page, E2E_OUTLETS.jakarta.name);
        expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
          theme === "dark",
        );

        await expect(page.locator("[data-slot='dashboard-today']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-attention']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-money-flow']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-activity']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-payables-aging']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-low-stock']")).toBeVisible();

        const geometry = await ledgerGeometry(page);
        expect(geometry.columns, `ledger columns at ${width}`).toBe(width >= 768 ? 2 : 1);

        if (width >= 1280) {
          expect(Math.abs(geometry.heroWidth / geometry.gridWidth - 8 / 12)).toBeLessThan(0.02);
          expect(Math.abs(geometry.attentionWidth / geometry.gridWidth - 4 / 12)).toBeLessThan(
            0.02,
          );
          expect(Math.abs(geometry.heroTop - geometry.attentionTop)).toBeLessThanOrEqual(1);
          expect(Math.abs(geometry.moneyTop - geometry.payablesTop)).toBeLessThanOrEqual(1);
          expect(
            Math.abs(geometry.lowStockTop - geometry.payablesBottom - 24),
            "payables to low stock gap",
          ).toBeLessThanOrEqual(1);
          expect(geometry.moneyLeft).toBeLessThan(geometry.attentionLeft);
        } else if (width >= 768) {
          expect(Math.abs(geometry.heroWidth - geometry.gridWidth)).toBeLessThanOrEqual(1);
          for (const row of geometry.rowFill) {
            expect(
              Math.abs(row.content - geometry.gridWidth),
              `row fill at ${width} ${theme}`,
            ).toBeLessThanOrEqual(2);
          }
        } else {
          expect(Math.abs(geometry.heroWidth - geometry.gridWidth)).toBeLessThanOrEqual(1);
        }

        const revenueCard = page.locator("[data-slot='dashboard-today']");
        await expect(revenueCard).toContainText(displayMoney(await dailyRevenue(page, outlet)));
        const reportLink = revenueCard.getByRole("link", { name: "Laporan harian" });
        await expect(reportLink).toHaveAttribute(
          "href",
          `/reports/daily-sales?from=${today}&to=${today}`,
        );
        await expect(revenueCard.locator("[data-slot='hero-sparkline']")).toHaveCount(1);

        const attention = page.locator("[data-slot='dashboard-attention']");
        await expect(attention.getByRole("heading", { name: "Perlu perhatian" })).toBeVisible();
        const stockLink = attention.getByRole("link", { name: /part di bawah stok minimum/ });
        await expect(stockLink).toHaveAttribute("href", "/inventory?view=stok&lowStock=true");

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `dashboard overflow at ${width} ${theme}`).toBeLessThanOrEqual(0);
      }
    }
  });

  test("money flow, activity, aging, stock, and outlet switch use live data", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const description = `Ledger dashboard E2E ${Date.now()}`;
    await createLabourTransaction(page, { description, unitPrice: "150000" });
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const money = page.locator("[data-slot='dashboard-money-flow']");
    await expect(money).toBeVisible();
    await expect(money.getByRole("heading", { name: "Arus uang" })).toBeVisible();
    await expect(
      page.getByRole("img", { name: /Grafik tren pendapatan dan jumlah transaksi/ }),
    ).toBeVisible();
    await expect(money.getByText("Metode pembayaran", { exact: true })).toBeVisible();
    await expect(money.getByText("Jenis baris", { exact: true })).toBeVisible();

    const stock = page.locator("[data-slot='dashboard-low-stock']");
    await expect(stock).toBeVisible();
    await expect(stock.getByRole("heading", { name: "Stok menipis" })).toBeVisible();
    await expect(stock.getByRole("link", { name: "Lihat stok", exact: true })).toHaveAttribute(
      "href",
      "/inventory?view=stok&lowStock=true",
    );

    const aging = page.locator("[data-slot='dashboard-payables-aging']");
    await expect(aging).toBeVisible();
    await expect(aging.getByRole("heading", { name: "Utang usaha" })).toBeVisible();
    await expect(aging.getByRole("link", { name: "Lihat aging", exact: true })).toHaveAttribute(
      "href",
      "/purchasing/aging",
    );

    const activity = page.locator("[data-slot='dashboard-activity']");
    await expect(activity).toBeVisible();
    await expect(activity.getByRole("heading", { name: "Aktivitas" })).toBeVisible();
    await expect(activity.locator("ol li").first()).toBeVisible();
    await expect(page.getByText(description)).toHaveCount(0);

    const jakartaId = await outletId(page, E2E_OUTLETS.jakarta.name);
    const bandungId = await outletId(page, E2E_OUTLETS.bandung.name);
    const hero = page.locator("[data-slot='dashboard-today']");
    await expect(hero).toContainText(displayMoney(await dailyRevenue(page, jakartaId)));

    await switchOutlet(page, E2E_OUTLETS.bandung);
    await expect(page.getByRole("main")).not.toContainText(E2E_OUTLETS.jakarta.name);
    await expect(hero).toContainText(displayMoney(await dailyRevenue(page, bandungId)));

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "dashboard overflow after outlet switch").toBeLessThanOrEqual(0);
  });

  test("light primary/default buttons use white text at WCAG AA contrast", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setTheme(page, "light");
    await page.emulateMedia({ colorScheme: "light" });

    const targets = [
      { path: "/transactions", name: "Transaksi baru", role: "link" },
      { path: "/settings/outlets", name: "Outlet baru", role: "button" },
    ] as const;

    for (const target of targets) {
      await page.goto(target.path);
      const button =
        target.role === "link"
          ? page.getByRole("link", { name: target.name }).filter({ visible: true }).first()
          : page.getByRole("button", { name: target.name }).filter({ visible: true }).first();
      await expect(button, `default button on ${target.path}`).toHaveAttribute(
        "data-variant",
        "default",
      );
      expect(
        await contrastRatio(button),
        `primary contrast on ${target.path}`,
      ).toBeGreaterThanOrEqual(4.5);
      await button.hover();
      expect(
        await contrastRatio(button),
        `hover contrast on ${target.path}`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    await page.goto("/pos");
    const addButton = page
      .getByRole("button", { name: /^Tambah .* ke keranjang/ })
      .filter({ visible: true })
      .first();
    await expect(addButton, "default button on /pos").toHaveAttribute("data-variant", "default");
    expect(await contrastRatio(addButton), "primary contrast on /pos").toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("cashier dashboard ledger", () => {
  test.use({ storageState: authFile("cashier") });

  test("shows the sales hero, stock attention, trend, activity, and stock without payables", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await expectDashboardHeader(page, E2E_OUTLETS.jakarta.name);

    await expect(page.locator("[data-slot='dashboard-today']")).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-attention']")).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-money-flow']")).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-activity']")).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-low-stock']")).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-payables-aging']")).toHaveCount(0);
    await expect(page.getByText("Metode pembayaran", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Jenis baris", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Utang usaha", { exact: true })).toHaveCount(0);

    const geometry = await ledgerGeometry(page);
    expect(geometry.columns).toBe(2);
    expect(Math.abs(geometry.heroTop - geometry.attentionTop)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.moneyTop - geometry.lowStockTop)).toBeLessThanOrEqual(1);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const report = page
      .locator("[data-slot='dashboard-money-flow']")
      .getByRole("link", { name: "Buka laporan" });
    await expect(report).toHaveAttribute("href", /\/reports\/daily-sales/);
    await report.click();
    await expect(page).toHaveURL(/\/reports\/daily-sales/);
    await expect(page.getByText(/Akses ditolak/)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});

test.describe("mechanic dashboard ledger", () => {
  test.use({ storageState: authFile("mechanic") });

  test("shows non-financial workload only, without money surfaces", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await expectDashboardHeader(page, E2E_OUTLETS.bandung.name);

    const hero = page.locator("[data-slot='dashboard-mechanic-today']");
    await expect(hero).toBeVisible();
    await expect(hero.getByText("Pekerjaan hari ini", { exact: true })).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-mechanic-work']")).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-money-flow']")).toHaveCount(0);
    await expect(page.locator("[data-slot='dashboard-attention']")).toHaveCount(0);
    await expect(page.locator("[data-slot='dashboard-payables-aging']")).toHaveCount(0);
    await expect(page.locator("[data-slot='dashboard-low-stock']")).toHaveCount(0);

    const main = page.getByRole("main");
    expect(await main.innerText()).not.toMatch(/\bRp\b/);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
