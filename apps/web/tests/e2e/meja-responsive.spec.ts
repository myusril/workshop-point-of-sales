import { expect, test } from "@playwright/test";

import { expectNoHorizontalOverflow, signInWithApi } from "./helpers";

/**
 * Meja v6 responsive contract for the surfaces with no dedicated width spec:
 * Beranda and Laporan. Orders/catalog/inventory already have their own width
 * loops; this file closes the reports/dashboard gap and asserts the summary
 * 1-column / 2x2 / 4-up track contract with resolved geometry.
 */
test.describe("Meja responsive shell and reports", () => {
  test.beforeEach(async ({ context }) => {
    await signInWithApi(context, "owner");
  });

  test("Beranda and Laporan fit 320, 390, 768, 1024, and 1440 px", async ({ page }) => {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/", "/reports"]) {
        await page.goto(path);
        await expectNoHorizontalOverflow(page);
      }
    }
  });

  test("end-of-day summary is 1 column below 480, 2x2 at 480-1199, 4-up at 1200+", async ({
    page,
  }) => {
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/reports?report=end-of-day");
      const summary = page.locator(".bo-summary:visible").first();
      await expect(summary).toBeVisible();
      const rows = await summary.evaluate((element) => {
        return new Set(
          Array.from(element.children).map((child) =>
            Math.round(child.getBoundingClientRect().top),
          ),
        ).size;
      });
      const columns = width < 480 ? 1 : width < 1200 ? 2 : 4;
      // The end-of-day summary has six items.
      expect(rows).toBe(Math.ceil(6 / columns));
    }
  });
});
