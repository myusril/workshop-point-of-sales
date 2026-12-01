import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { expectNoHorizontalOverflow, signInWithApi } from "./helpers";

/**
 * Meja v6 web parity gate for the modules migrated after the orders/reports
 * pass: Beranda, Produk & Jasa, Pelanggan, Kendaraan, Stok, transfer, Log
 * audit, Pengguna, Outlet, Pengaturan, and login. Every width in the contract
 * is checked for page overflow, and the record tables must switch to stacked
 * records below 768 px with no clipped values.
 */
const WIDTHS = [320, 390, 768, 1024, 1440] as const;

const TABLE_ROUTES = [
  "/orders",
  "/catalog",
  "/customers",
  "/vehicles",
  "/inventory",
  "/inventory/transfers",
  "/audit",
  "/users",
  "/outlets",
] as const;

const PARITY_ROUTES = ["/", "/settings", ...TABLE_ROUTES] as const;

/** Orders already ships its own stacked list; only DataTable routes are checked here. */
const STACKED_ROUTES = TABLE_ROUTES.filter((route) => route !== "/orders");

async function analyze(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));
}

async function expectUsableTargets(page: Page, route: string) {
  const undersized = await page.evaluate(() => {
    const controls = Array.from(
      document.querySelectorAll<HTMLElement>("button, input, select, textarea"),
    );
    return controls
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        const type = element.getAttribute("type");
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          type !== "checkbox" &&
          type !== "radio" &&
          rect.height < 43.5
        );
      })
      .map((element) => ({
        tag: element.tagName.toLowerCase(),
        label:
          element.getAttribute("aria-label") ??
          element.getAttribute("name") ??
          (element.textContent ?? "").trim().slice(0, 40),
        height: Math.round(element.getBoundingClientRect().height),
      }));
  });

  expect(undersized, `${route} controls must be at least 44 px tall`).toEqual([]);
}

async function expectRecordsFit(page: Page, route: string) {
  const clipped = await page.evaluate(() => {
    return Array.from(document.querySelectorAll<HTMLElement>(".bo-record")).flatMap((record) =>
      Array.from(record.querySelectorAll<HTMLElement>(".bo-record__value, .bo-record__identity"))
        .filter((value) => value.scrollWidth > value.clientWidth + 1)
        .map((value) => (value.textContent ?? "").trim().slice(0, 60)),
    );
  });

  expect(clipped, `${route} stacked records must not clip values`).toEqual([]);
}

test.describe("login parity", () => {
  test("login fits 320–1440 and has no axe violations", async ({ page }) => {
    test.setTimeout(120_000);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/login");
      await expect(page.getByRole("heading", { level: 1, name: "Masuk" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expectUsableTargets(page, `/login@${width}`);
      expect(await analyze(page), `/login@${width}`).toEqual([]);
    }
  });
});

test.describe("back-office parity", () => {
  test.beforeEach(async ({ context }) => {
    await signInWithApi(context, "owner");
  });

  test("every migrated module fits 320–1440 and switches records below 768", async ({ page }) => {
    test.setTimeout(180_000);

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of PARITY_ROUTES) {
        await page.goto(route);
        await expect(page.getByRole("heading", { level: 1 }), route).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await expectUsableTargets(page, `${route}@${width}`);
      }

      for (const route of STACKED_ROUTES) {
        await page.goto(route);
        if (width < 768) {
          const recordCount = await page.locator(".bo-record").count();
          if (recordCount > 0) {
            await expect(page.locator(".bo-record").first(), `${route}@${width}`).toBeVisible();
            await expectRecordsFit(page, `${route}@${width}`);
          } else {
            // A seeded-empty list still proves the table chrome is not exposed.
            await expect(page.locator(".bo-state, p.bo-muted").first(), `${route}@${width}`).toBeVisible();
          }
          await expect(page.locator(".bo-table-view").first()).toBeHidden();
        } else {
          await expect(page.locator(".bo-table-view").first(), `${route}@${width}`).toBeVisible();
          await expect(page.locator(".bo-record").first()).toBeHidden();
        }
      }
    }
  });

  test("axe sweep passes at 320, 390, 768, 1024, and 1440", async ({ page }) => {
    test.setTimeout(240_000);

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of PARITY_ROUTES) {
        await page.goto(route);
        await expect(page.getByRole("heading", { level: 1 }), route).toBeVisible();
        expect(await analyze(page), `${route}@${width}`).toEqual([]);
      }
    }
  });
});
