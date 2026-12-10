import { expect, test, type Page } from "@playwright/test";
import { authFile } from "./support/paths";

test.describe.configure({ timeout: 180_000 });
test.use({ storageState: authFile("owner") });

async function expectNoOverflow(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, label).toBeLessThanOrEqual(0);
}

async function createEmptyOutlet(page: Page): Promise<string> {
  const suffix = `${Date.now()}`.slice(-6);
  const response = await page.request.post("/api/v1/outlets", {
    data: { code: `E2E-KOSONG-${suffix}`, name: `03 Kosong ${suffix}`, taxRate: "11.00" },
  });
  expect(response.status()).toBe(201);
  const body = (await response.json()) as { data: { id: string } };
  const baseURL = test.info().project.use.baseURL ?? "http://127.0.0.1:3100";
  await page.context().addCookies([
    {
      name: "active_outlet",
      value: body.data.id,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  return body.data.id;
}

test.describe("WP22 workshop ledger geometry", () => {
  test("dashboard ledger keeps the 8/4 pair and fills every row at 390/768/1024/1440", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [390, 768, 1024, 1440] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/dashboard");
        await page.waitForLoadState("networkidle");

        await expect(page.getByRole("heading", { level: 1, name: "Dasbor" })).toHaveCount(1);
        await expect(page.locator("[data-slot='stat-card']")).toHaveCount(0);
        await expect(page.locator("[data-slot='dashboard-today']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-attention']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-money-flow']")).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-activity']")).toBeVisible();

        const geometry = await page.evaluate(() => {
          const grid = document.querySelector<HTMLElement>("[data-slot='dashboard-ledger']");
          if (!grid) throw new Error("dashboard ledger grid missing");
          const gridRect = grid.getBoundingClientRect();
          const gap = Number.parseFloat(getComputedStyle(grid).gap) || 0;
          const children = (Array.from(grid.children) as HTMLElement[]).filter(
            (child) => child.getBoundingClientRect().width > 0,
          );
          const rows = new Map<number, { width: number; count: number }>();
          for (const child of children) {
            const rect = child.getBoundingClientRect();
            const key = Math.round(rect.top);
            const row = rows.get(key) ?? { width: 0, count: 0 };
            rows.set(key, { width: row.width + rect.width, count: row.count + 1 });
          }
          const slot = (name: string) =>
            document.querySelector<HTMLElement>(`[data-slot="${name}"]`)?.getBoundingClientRect() ??
            null;
          const leafSlots = [
            "dashboard-today",
            "dashboard-attention",
            "dashboard-money-flow",
            "dashboard-activity",
            "dashboard-payables-aging",
            "dashboard-low-stock",
          ]
            .map((name) => slot(name))
            .filter((rect): rect is DOMRect => rect !== null);
          const railGap = (name: string) => {
            const card = document.querySelector<HTMLElement>(`[data-slot="${name}"]`);
            if (!card) return null;
            const content = card.lastElementChild;
            const last = content?.lastElementChild ?? content;
            if (!last) return null;
            return card.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
          };
          return {
            gridWidth: gridRect.width,
            domOrder: Array.from(grid.querySelectorAll<HTMLElement>("[data-slot^='dashboard-']"))
              .map((node) => node.getAttribute("data-slot"))
              .filter(
                (name) => name !== "dashboard-right-rail" && name !== "dashboard-trend-chart",
              ),
            leftTracks: new Set(leafSlots.map((rect) => Math.round(rect.left))).size,
            heroWidth: slot("dashboard-today")?.width ?? 0,
            attentionWidth: slot("dashboard-attention")?.width ?? 0,
            attentionHeight: slot("dashboard-attention")?.height ?? 0,
            heroHeight: slot("dashboard-today")?.height ?? 0,
            railGaps: {
              attention: railGap("dashboard-attention"),
              payables: railGap("dashboard-payables-aging"),
              lowStock: railGap("dashboard-low-stock"),
            },
            railInterCardGap:
              (slot("dashboard-low-stock")?.top ?? 0) -
              (slot("dashboard-payables-aging")?.bottom ?? 0),
            rightRailTop: slot("dashboard-right-rail")?.top ?? -1,
            moneyTop: slot("dashboard-money-flow")?.top ?? -1,
            rowFill: [...rows.values()].map((row) => ({
              content: row.width + gap * (row.count - 1),
              width: gridRect.width,
            })),
          };
        });

        expect(geometry.domOrder, `DOM order at ${width}`).toEqual([
          "dashboard-today",
          "dashboard-attention",
          "dashboard-money-flow",
          "dashboard-activity",
          "dashboard-payables-aging",
          "dashboard-low-stock",
        ]);
        expect(geometry.leftTracks, `left tracks at ${width}`).toBe(width >= 768 ? 2 : 1);
        if (width >= 1280) {
          expect(Math.abs(geometry.heroWidth / geometry.gridWidth - 8 / 12)).toBeLessThan(0.02);
          expect(Math.abs(geometry.attentionWidth / geometry.gridWidth - 4 / 12)).toBeLessThan(
            0.02,
          );
          for (const [name, gapValue] of Object.entries(geometry.railGaps)) {
            expect(gapValue, `${name} content-to-card gap at ${width}`).not.toBeNull();
            expect(gapValue!, `${name} content-to-card gap at ${width}`).toBeLessThanOrEqual(25.5);
          }
          expect(
            geometry.railInterCardGap,
            `payables to low stock gap at ${width}`,
          ).toBeGreaterThanOrEqual(23.5);
          expect(
            geometry.railInterCardGap,
            `payables to low stock gap at ${width}`,
          ).toBeLessThanOrEqual(24.5);
          expect(geometry.rightRailTop, `right rail top at ${width}`).toBeCloseTo(
            geometry.moneyTop,
            0,
          );
          expect(
            geometry.attentionHeight,
            `attention is compact against the hero at ${width}`,
          ).toBeLessThan(geometry.heroHeight);
        } else if (width >= 768) {
          for (const row of geometry.rowFill) {
            expect(Math.abs(row.content - row.width), `row fill at ${width}`).toBeLessThanOrEqual(
              2,
            );
          }
        } else {
          expect(Math.abs(geometry.heroWidth - geometry.gridWidth)).toBeLessThanOrEqual(1);
        }

        await expectNoOverflow(page, `dashboard overflow at ${width} ${colorScheme}`);
      }
    }
  });

  test("POS catalogue is a compact row, 2 columns, then 3 columns at the 640/1024 edges", async ({
    page,
  }) => {
    for (const width of [390, 639, 640, 1023, 1024, 1440] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/pos");
      const grid = page
        .getByRole("tabpanel", { name: "Sparepart" })
        .locator('[data-catalogue="parts"]');
      await expect(grid).toBeVisible();
      expect(
        await grid.evaluate(
          (node) => getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length,
        ),
        `catalogue columns at ${width}`,
      ).toBe(width < 640 ? 1 : width < 1024 ? 2 : 3);
      const card = grid.locator('[data-slot="pos-catalogue-card"]').first();
      expect(
        await card.evaluate((node) => getComputedStyle(node).flexDirection),
        `card direction at ${width}`,
      ).toBe(width < 640 ? "row" : "column");
      await expectNoOverflow(page, `pos overflow at ${width}`);
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pos");
    const ticket = await page.locator('[data-slot="service-ticket"]').boundingBox();
    expect(ticket).not.toBeNull();
    expect(ticket!.width).toBeGreaterThanOrEqual(380);
    expect(ticket!.width).toBeLessThanOrEqual(404);
  });
});

test.describe("WP22 empty states", () => {
  test("an outlet with no activity shows honest empty ledger and ticket surfaces", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await createEmptyOutlet(page);
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const hero = page.locator("[data-slot='dashboard-today']");
    await expect(hero).toContainText("Belum ada transaksi final hari ini.");
    const attention = page.locator("[data-slot='dashboard-attention']");
    await expect(attention.getByText("Tidak ada yang perlu ditindak hari ini.")).toBeVisible();
    const money = page.locator("[data-slot='dashboard-money-flow']");
    await expect(money.getByText("Belum ada transaksi final pada 7 hari terakhir.")).toBeVisible();
    await expect(money.getByText("Metode pembayaran", { exact: true })).toBeVisible();
    await expect(money.getByText("Jenis baris", { exact: true })).toBeVisible();
    await expect(money.getByText("Belum ada pembayaran final pada 7 hari terakhir.")).toBeVisible();
    await expect(
      page.locator("[data-slot='dashboard-activity']").getByRole("link", {
        name: "Transaksi baru",
      }),
    ).toBeVisible();
    await expect(
      page
        .locator("[data-slot='dashboard-payables-aging']")
        .getByText("Tidak ada utang supplier yang tersisa."),
    ).toBeVisible();
    await expect(
      page
        .locator("[data-slot='dashboard-low-stock']")
        .getByText("Semua part aktif berada di atas stok minimum."),
    ).toBeVisible();
    await expectNoOverflow(page, "empty dashboard overflow");

    await page.goto("/pos");
    const ticket = page.locator('[data-slot="service-ticket"]');
    await expect(ticket.getByText("Keranjang masih kosong")).toBeVisible();
    await expect(ticket.getByRole("button", { name: "Tambah jasa manual" })).toBeVisible();
    await expect(page.getByText("Belum ada transaksi final")).toHaveCount(0);
    await expectNoOverflow(page, "empty ticket overflow");

    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/dashboard");
      await page.waitForLoadState("networkidle");
      await expectNoOverflow(page, `empty dashboard ${colorScheme}`);
      await page.goto("/pos");
      await expect(ticket.getByText("Keranjang masih kosong")).toBeVisible();
      await expectNoOverflow(page, `empty ticket ${colorScheme}`);
    }
  });
});
