import { expect, test, type Locator, type Page } from "@playwright/test";
import { authFile } from "./support/paths";
import { currentActorOutletId, jakartaToday } from "./support/reports";

test.describe.configure({ timeout: 180_000 });

const STAT_GRID = "[data-slot='stat-grid']";
const DASHBOARD_SUBTITLE = "Pantau aktivitas outlet dan kesiapan akses staf.";

async function setTheme(page: Page, theme: "light" | "dark"): Promise<void> {
  await page.addInitScript((selectedTheme) => {
    try {
      window.localStorage.setItem("workshop-pos-theme", selectedTheme);
    } catch {
      // localStorage may be unavailable before the document exists.
    }
  }, theme);
}

async function expectDashboardHierarchy(page: Page): Promise<void> {
  const title = page.getByRole("heading", { level: 1, name: "Dasbor" });
  await expect(title).toHaveCount(1);
  await expect(title).toHaveClass(/sr-only/);
  const titleBox = await title.boundingBox();
  expect(titleBox?.height ?? 0, "the h1 is visually hidden").toBeLessThanOrEqual(1);

  await expect(page.locator("[data-slot='page-header']")).toHaveCount(0);
  await expect(page.getByText(DASHBOARD_SUBTITLE)).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 2, name: /Selamat datang/ })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Ringkasan hari ini" })).toBeVisible();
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

test.describe("owner dashboard stat summary", () => {
  test.use({ storageState: authFile("owner") });

  test("one hidden h1, banner-first hierarchy, and a responsive four-card grid", async ({
    page,
  }) => {
    const today = jakartaToday();
    const outletId = await currentActorOutletId(page);

    for (const width of [390, 768, 1440] as const) {
      for (const theme of ["light", "dark"] as const) {
        await page.setViewportSize({ width, height: 900 });
        await setTheme(page, theme);
        await page.goto("/dashboard");
        await expectDashboardHierarchy(page);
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

        const bannerBox = await page
          .getByRole("heading", { level: 2, name: /Selamat datang/ })
          .boundingBox();
        const statsBox = await page
          .getByRole("heading", { level: 2, name: "Ringkasan hari ini" })
          .boundingBox();
        expect(bannerBox).not.toBeNull();
        expect(statsBox).not.toBeNull();
        expect(bannerBox!.y, "banner precedes the stats").toBeLessThan(statsBox!.y);

        const revenueHref = await grid
          .getByRole("link", { name: /Penjualan final/ })
          .getAttribute("href");
        expect(revenueHref).toBe(`/reports/daily-sales?from=${today}&to=${today}`);
        await expect(grid.getByRole("link", { name: /Transaksi final/ })).toHaveAttribute(
          "href",
          "/transactions",
        );
        await expect(grid.getByRole("link", { name: /Utang supplier/ })).toHaveAttribute(
          "href",
          "/purchasing/payables",
        );

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `dashboard overflow at ${width} ${theme}`).toBeLessThanOrEqual(0);
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    const report = await page.request.get(
      `/api/v1/reports/daily-sales?outletId=${outletId}&from=${today}&to=${today}`,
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

  test("light primary/default buttons use white text at WCAG AA contrast", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await setTheme(page, "light");
    await page.emulateMedia({ colorScheme: "light" });

    const targets = [
      { path: "/dashboard", name: "Transaksi baru", role: "link" },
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

test.describe("cashier dashboard metrics", () => {
  test.use({ storageState: authFile("cashier") });

  test("financial and low-stock metrics replace payables", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await expectDashboardHierarchy(page);

    const grid = page.locator(STAT_GRID).filter({ visible: true });
    await expect(grid.locator("[data-slot='stat-card']")).toHaveCount(4);
    for (const label of ["Penjualan final", "Transaksi final", "Rata-rata transaksi"]) {
      await expect(grid.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(grid.getByText("Stok menipis", { exact: true })).toBeVisible();
    await expect(grid.getByText("Utang supplier", { exact: true })).toHaveCount(0);
    await expect(grid.getByRole("link", { name: /Stok menipis/ })).toHaveAttribute(
      "href",
      "/inventory?view=stok",
    );
    await expect(grid.getByRole("link", { name: /Penjualan final/ })).toBeVisible();
  });
});

test.describe("mechanic dashboard metrics", () => {
  test.use({ storageState: authFile("mechanic") });

  test("shows only non-financial workload metrics", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await expectDashboardHierarchy(page);

    const grid = page.locator(STAT_GRID).filter({ visible: true });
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
    const text = await grid.innerText();
    expect(text).not.toMatch(/\bRp\b/);
    await expect(grid.getByRole("link", { name: /Servis saya hari ini/ })).toHaveAttribute(
      "href",
      `/reports/mechanic-workload?from=${jakartaToday()}&to=${jakartaToday()}`,
    );
  });
});
