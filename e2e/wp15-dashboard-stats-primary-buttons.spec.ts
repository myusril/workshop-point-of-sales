import { expect, test, type Locator, type Page } from "@playwright/test";
import { authFile } from "./support/paths";
import { E2E_CUSTOMERS, E2E_OUTLETS } from "./support/fixtures";
import { jakartaToday } from "./support/reports";
import { createLabourTransaction, switchOutlet } from "./support/transactions";

test.describe.configure({ timeout: 180_000 });

const STAT_GRID = "[data-slot='stat-grid']";
const DASHBOARD_SUBTITLE = "Statistik dan performa outlet aktif. Ganti outlet dari sidebar.";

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

async function expectDashboardHeader(page: Page): Promise<void> {
  const title = page.getByRole("heading", { level: 1, name: "Dasbor" });
  await expect(title).toHaveCount(1);
  await expect(title).toBeVisible();
  await expect(title).not.toHaveClass(/sr-only/);
  const titleBox = await title.boundingBox();
  expect(titleBox?.height ?? 0, "the dashboard h1 is visible").toBeGreaterThan(16);

  await expect(page.getByText(DASHBOARD_SUBTITLE, { exact: true })).toBeVisible();
  await expect(page.getByText("Hari ini", { exact: true })).toBeVisible();
  await expect(page.getByText("7 hari terakhir", { exact: true })).toBeVisible();
  await expect(page.locator("[data-slot='page-header']")).toHaveCount(0);

  await expect(page.getByRole("heading", { name: /Selamat datang/ })).toHaveCount(0);
  for (const legacy of [
    "Konteks outlet",
    "Detail outlet",
    "Fondasi aktif",
    "Akses seluruh outlet",
  ]) {
    await expect(page.getByText(legacy, { exact: true })).toHaveCount(0);
  }
  await expect(
    page.locator('#main-content img[src="/illustrations/dashboard-welcome.svg"]'),
  ).toHaveCount(0);
}

async function expectPerformanceGeometry(page: Page): Promise<void> {
  const geometry = await page.evaluate(() => {
    const grid = document.querySelector<HTMLElement>("[data-slot='dashboard-performance-grid']");
    if (!grid) return null;
    const cards = Array.from(grid.children).map((child) => {
      const card = child as HTMLElement;
      const rect = card.getBoundingClientRect();
      const content = card.querySelector<HTMLElement>("[data-slot='card-content']");
      const last = content?.lastElementChild;
      return {
        slot: card.getAttribute("data-slot"),
        top: rect.top,
        bottom: rect.bottom,
        contentGap: last ? rect.bottom - last.getBoundingClientRect().bottom : null,
      };
    });
    const gridRect = grid.getBoundingClientRect();
    const rows = new Map<number, number[]>();
    for (const card of cards) {
      const key = Math.round(card.top);
      rows.set(key, [...(rows.get(key) ?? []), card.bottom]);
    }
    return {
      cards,
      bottomGap: gridRect.bottom - Math.max(...cards.map((card) => card.bottom)),
      rowSpreads: [...rows.values()].map((bottoms) => Math.max(...bottoms) - Math.min(...bottoms)),
      gridGap: getComputedStyle(grid).gap,
    };
  });

  if (!geometry) throw new Error("dashboard performance grid is missing");
  expect(geometry.cards.length).toBeGreaterThanOrEqual(3);
  expect(geometry.gridGap).toBe("24px");
  for (const card of geometry.cards) {
    expect(card.slot, "every performance grid child is a card").toMatch(/^dashboard-/);
    expect(card.contentGap, `${card.slot} content gap`).not.toBeNull();
    // Card padding is 24 px; the 1 px border makes the measured gap 25.
    expect(card.contentGap!, `${card.slot} content gap`).toBeLessThanOrEqual(25.5);
  }
  expect(Math.max(...geometry.rowSpreads), "cards in a row end together").toBeLessThanOrEqual(1.5);
  expect(geometry.bottomGap, "no page band under the last grid row").toBeLessThanOrEqual(25.5);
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
    // Hover uses primary/90, so composite the translucent surface on white.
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

test.describe("owner dashboard performance summary", () => {
  test.use({ storageState: authFile("owner") });

  test("compact header, four KPI cards, and responsive density", async ({ page }) => {
    const today = jakartaToday();
    const outlet = await outletId(page, E2E_OUTLETS.jakarta.name);

    for (const width of [390, 768, 1024, 1440] as const) {
      for (const theme of ["light", "dark"] as const) {
        await page.setViewportSize({ width, height: 900 });
        await setTheme(page, theme);
        await page.goto("/dashboard");
        await page.waitForLoadState("networkidle");
        await expectDashboardHeader(page);
        expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
          theme === "dark",
        );

        const grid = page.locator(STAT_GRID).filter({ visible: true });
        await expect(grid).toHaveCount(1);
        await expect(grid.locator("[data-slot='stat-card']")).toHaveCount(4);
        for (const label of [
          "Penjualan final",
          "Transaksi final",
          "Rata-rata transaksi",
          "Utang supplier",
        ]) {
          await expect(grid.getByText(label, { exact: true })).toBeVisible();
        }

        const columns = await grid.evaluate((node) => {
          const template = getComputedStyle(node).gridTemplateColumns;
          return template.split(" ").filter(Boolean).length;
        });
        expect(columns, `stat columns at ${width} ${theme}`).toBe(
          width >= 1280 ? 4 : width >= 640 ? 2 : 1,
        );

        const performanceColumns = await page.evaluate(() => {
          const performanceGrid = document.querySelector(
            "[data-slot='dashboard-performance-grid']",
          );
          if (!performanceGrid) return 0;
          return new Set(
            [...performanceGrid.children].map((child) =>
              Math.round(child.getBoundingClientRect().left),
            ),
          ).size;
        });
        expect(performanceColumns, `performance columns at ${width} ${theme}`).toBe(
          width >= 1280 ? 3 : width >= 640 ? 2 : 1,
        );

        const revenueCard = grid.getByRole("link", { name: /Penjualan final/ });
        await expect(revenueCard).toHaveAttribute(
          "href",
          `/reports/daily-sales?from=${today}&to=${today}`,
        );
        await expect(grid.getByRole("link", { name: /Utang supplier/ })).toHaveAttribute(
          "href",
          "/purchasing/payables",
        );

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `dashboard overflow at ${width} ${theme}`).toBeLessThanOrEqual(0);
        await expectPerformanceGeometry(page);
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    const report = await page.request.get(
      `/api/v1/reports/daily-sales?outletId=${outlet}&from=${today}&to=${today}`,
    );
    expect(report.status()).toBe(200);
    const body = (await report.json()) as { data: { totals: { transactionCount: number } } };
    const countCard = page
      .locator(STAT_GRID)
      .filter({ visible: true })
      .getByRole("link", { name: /^Transaksi final/ });
    await expect(countCard).toContainText(
      new Intl.NumberFormat("id-ID").format(body.data.totals.transactionCount),
    );
  });

  test("seven-day trend, composition, operational cards, and outlet switch use live data", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const description = `Tren dashboard E2E ${Date.now()}`;
    await createLabourTransaction(page, { description, unitPrice: "150000" });
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const trend = page.locator("[data-slot='dashboard-trend-chart']");
    await expect(trend).toBeVisible();
    await expect(
      page.getByRole("img", { name: /Grafik tren pendapatan dan jumlah transaksi/ }),
    ).toBeVisible();
    await expect(trend.locator("svg title")).toContainText("Grafik tren pendapatan");
    await expect(trend.locator("ul.sr-only li")).toHaveCount(7);

    const composition = page.locator("[data-slot='dashboard-composition']");
    await expect(composition).toBeVisible();
    await expect(composition.getByText("Komposisi pembayaran", { exact: true })).toBeVisible();
    await expect(composition.getByText("Jenis baris", { exact: true })).toBeVisible();
    await expect(composition.getByText("Jasa", { exact: true })).toBeVisible();

    const lowStock = page.locator("[data-slot='dashboard-low-stock']");
    await expect(lowStock).toBeVisible();
    await expect(lowStock.getByText("Stok menipis", { exact: true })).toBeVisible();
    await expect(lowStock.getByRole("link", { name: "Lihat stok", exact: true })).toHaveAttribute(
      "href",
      "/inventory?view=stok&lowStock=true",
    );

    const aging = page.locator("[data-slot='dashboard-payables-aging']");
    await expect(aging).toBeVisible();
    await expect(aging.getByText("Aging utang", { exact: true })).toBeVisible();
    await expect(aging.getByRole("link", { name: "Lihat aging", exact: true })).toHaveAttribute(
      "href",
      "/purchasing/aging",
    );

    await expect(page.locator("[data-slot='dashboard-recent-transactions']")).toBeVisible();
    await expect(page.getByText(description)).toHaveCount(0);
    await expectPerformanceGeometry(page);

    await page.evaluate(() => localStorage.setItem("workshop-pos-theme", "dark"));
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expectPerformanceGeometry(page);

    const jakartaId = await outletId(page, E2E_OUTLETS.jakarta.name);
    const bandungId = await outletId(page, E2E_OUTLETS.bandung.name);
    const revenueCard = page
      .locator(STAT_GRID)
      .filter({ visible: true })
      .getByRole("link", { name: /Penjualan final/ });

    await expect(revenueCard).toContainText(displayMoney(await dailyRevenue(page, jakartaId)));

    await switchOutlet(page, E2E_OUTLETS.bandung);
    await expect(page.getByRole("main")).not.toContainText(E2E_OUTLETS.jakarta.name);
    await expect(revenueCard).toContainText(displayMoney(await dailyRevenue(page, bandungId)));

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "dashboard overflow after outlet switch").toBeLessThanOrEqual(0);

    // Sparse composition: two labour-only, unpaid transactions leave one active
    // composition row. The paired card must fill its row, not leave an internal gap.
    await page.evaluate(() => localStorage.setItem("workshop-pos-theme", "light"));
    const sparseDescription = `Sparse composition E2E ${Date.now()}`;
    for (const suffix of ["A", "B"]) {
      await createLabourTransaction(page, {
        customerName: E2E_CUSTOMERS.bandung.name,
        description: `${sparseDescription} ${suffix}`,
        unitPrice: "100000",
      });
    }
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const sparseComposition = page.locator("[data-slot='dashboard-composition']");
    await expect(sparseComposition).toBeVisible();
    await expect(sparseComposition.getByText("Jenis baris", { exact: true })).toBeVisible();
    await expect(sparseComposition.getByText("Metode pembayaran", { exact: true })).toHaveCount(0);

    const sparseGeometry = await page.evaluate(() => {
      const card = document.querySelector("[data-slot='dashboard-composition']");
      const content = card?.querySelector("[data-slot='card-content']");
      const activeRows = content?.children[0];
      const footer = content?.children[1];
      const list = activeRows?.querySelector("ul");
      const grid = document.querySelector("[data-slot='dashboard-performance-grid']");
      return {
        activeToFooter:
          activeRows && footer
            ? footer.getBoundingClientRect().top - activeRows.getBoundingClientRect().bottom
            : null,
        listToFooter:
          list && footer
            ? footer.getBoundingClientRect().top - list.getBoundingClientRect().bottom
            : null,
        columns: grid
          ? new Set(
              [...grid.children].map((child) => Math.round(child.getBoundingClientRect().left)),
            ).size
          : 0,
        cardHeight: card?.getBoundingClientRect().height ?? null,
      };
    });
    expect(sparseGeometry.activeToFooter, "sparse active rows to footer").not.toBeNull();
    expect(sparseGeometry.activeToFooter!).toBeLessThanOrEqual(25.5);
    expect(sparseGeometry.listToFooter, "sparse list to footer").not.toBeNull();
    expect(sparseGeometry.listToFooter!).toBeLessThanOrEqual(25.5);
    expect(sparseGeometry.columns, "sparse 1440 performance columns").toBe(3);
    expect(sparseGeometry.cardHeight ?? 0).toBeGreaterThan(400);
    await expectPerformanceGeometry(page);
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

      const style = await button.evaluate((node) => {
        const computed = getComputedStyle(node);
        return { color: computed.color, background: computed.backgroundColor };
      });
      expect(style.color, `white foreground on ${target.path}`).toBe("rgb(255, 255, 255)");
      expect(style.background, `solid primary surface on ${target.path}`).not.toBe(
        "rgba(0, 0, 0, 0)",
      );

      const contrast = await contrastRatio(button);
      expect(contrast, `primary contrast on ${target.path}`).toBeGreaterThanOrEqual(4.5);

      await button.hover();
      const hoverContrast = await contrastRatio(button);
      expect(hoverContrast, `hover contrast on ${target.path}`).toBeGreaterThanOrEqual(4.5);
    }

    await page.goto("/pos");
    const addButton = page
      .getByRole("button", { name: /^Tambah .* ke keranjang/ })
      .filter({ visible: true })
      .first();
    await expect(addButton, "default button on /pos").toHaveAttribute("data-variant", "default");
    const posStyle = await addButton.evaluate((node) => {
      const computed = getComputedStyle(node);
      return { color: computed.color, background: computed.backgroundColor };
    });
    expect(posStyle.color, "white foreground on /pos").toBe("rgb(255, 255, 255)");
    expect(posStyle.background, "solid primary surface on /pos").not.toBe("rgba(0, 0, 0, 0)");
    expect(await contrastRatio(addButton), "primary contrast on /pos").toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("cashier dashboard performance", () => {
  test.use({ storageState: authFile("cashier") });

  test("financial and low-stock metrics replace payables and revenue composition", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await expectDashboardHeader(page);

    const grid = page.locator(STAT_GRID).filter({ visible: true });
    await expect(grid.locator("[data-slot='stat-card']")).toHaveCount(4);
    for (const label of ["Penjualan final", "Transaksi final", "Rata-rata transaksi"]) {
      await expect(grid.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(grid.getByText("Stok menipis", { exact: true })).toBeVisible();
    await expect(grid.getByText("Utang supplier", { exact: true })).toHaveCount(0);
    await expect(grid.getByRole("link", { name: /Stok menipis/ })).toHaveAttribute(
      "href",
      "/inventory?view=stok&lowStock=true",
    );

    await expect(page.getByText("Tren penjualan 7 hari", { exact: true })).toBeVisible();
    await expect(page.getByText("Komposisi pembayaran", { exact: true })).toHaveCount(0);
    await expect(page.locator("[data-slot='dashboard-payables-aging']")).toHaveCount(0);
    await expect(page.locator("[data-slot='dashboard-low-stock']")).toBeVisible();
    await expect(page.locator("[data-slot='dashboard-recent-transactions']")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("mechanic dashboard performance", () => {
  test.use({ storageState: authFile("mechanic") });

  test("shows only non-financial service workload metrics", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await expectDashboardHeader(page);

    const grid = page.locator(STAT_GRID).filter({ visible: true });
    await expect(grid.locator("[data-slot='stat-card']")).toHaveCount(2);
    await expect(grid.getByText("Servis saya hari ini", { exact: true })).toBeVisible();
    await expect(grid.getByText("Kuantitas jasa", { exact: true })).toBeVisible();
    for (const label of [
      "Penjualan final",
      "Transaksi final",
      "Rata-rata transaksi",
      "Utang supplier",
      "Stok menipis",
    ]) {
      await expect(grid.getByText(label, { exact: true })).toHaveCount(0);
    }
    await expect(grid.getByRole("link", { name: /Servis saya hari ini/ })).toHaveAttribute(
      "href",
      `/reports/mechanic-workload?from=${jakartaToday()}&to=${jakartaToday()}`,
    );

    const main = page.getByRole("main");
    expect(await main.innerText()).not.toMatch(/\bRp\b/);
    await expect(page.getByText("Tren penjualan 7 hari", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Komposisi pembayaran", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Aging utang", { exact: true })).toHaveCount(0);
    await expect(page.locator("[data-slot='dashboard-mechanic-work']")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
