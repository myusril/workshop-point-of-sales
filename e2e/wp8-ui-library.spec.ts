import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { createSupplier, uniqueSuffix } from "./support/purchasing";

test.describe("WP8 UI library behaviour", () => {
  test.use({ storageState: authFile("owner") });

  test("sidebar collapses, persists, expands by rail, shows tooltips, and toggles with Control+B", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");

    const banner = page.getByRole("banner");
    const trigger = banner.getByRole("button", { name: "Buka atau tutup navigasi" });
    const rail = page.locator('[data-sidebar="rail"]');
    const sidebar = page.locator('[data-slot="sidebar"][data-state]');

    await expect(sidebar).toHaveAttribute("data-state", "expanded");
    await trigger.click();
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");

    const collapsedCookie = (await page.context().cookies()).find(
      (cookie) => cookie.name === "sidebar_state",
    );
    expect(collapsedCookie?.value).toBe("false");

    await page.reload();
    await expect(page.locator('[data-slot="sidebar"][data-state]')).toHaveAttribute(
      "data-state",
      "collapsed",
    );

    await rail.click();
    await expect(page.locator('[data-slot="sidebar"][data-state]')).toHaveAttribute(
      "data-state",
      "expanded",
    );

    await trigger.click();
    await expect(page.locator('[data-slot="sidebar"][data-state]')).toHaveAttribute(
      "data-state",
      "collapsed",
    );
    const navLink = page
      .getByRole("navigation", { name: "Navigasi utama" })
      .getByRole("link", { name: "Transaksi", exact: true });
    await navLink.hover();
    await expect(page.getByRole("tooltip").filter({ hasText: "Transaksi" })).toBeVisible();
    await page.mouse.move(700, 300);

    await page.keyboard.press("Control+b");
    await expect(page.locator('[data-slot="sidebar"][data-state]')).toHaveAttribute(
      "data-state",
      "expanded",
    );
    await page.keyboard.press("Control+b");
    await expect(page.locator('[data-slot="sidebar"][data-state]')).toHaveAttribute(
      "data-state",
      "collapsed",
    );
  });

  test("mobile navigation Sheet opens with focus inside and Escape restores the header trigger", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");

    const trigger = page.getByRole("banner").getByRole("button", {
      name: "Buka atau tutup navigasi",
    });
    await trigger.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    expect(
      await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
    ).toBe(true);

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("DialogShell moves focus inside and Escape restores the trigger", async ({ page }) => {
    await page.goto("/settings/outlets");
    const trigger = page.getByRole("button", { name: "Outlet baru" });
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(
      await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
    ).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("AlertDialog focuses cancel, traps Tab, and Escape restores the trigger", async ({
    page,
  }) => {
    const supplier = await createSupplier(page, { name: `WP8 A11Y Supplier ${uniqueSuffix()}` });
    await page.goto(`/purchasing/suppliers/${supplier.id}`);
    const trigger = page.getByRole("button", { name: "Nonaktifkan supplier" });
    await trigger.click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();

    const focusInside = () =>
      page.evaluate(() => document.activeElement?.closest('[role="alertdialog"]') !== null);
    expect(await focusInside()).toBe(true);
    for (let index = 0; index < 4; index += 1) {
      await page.keyboard.press("Tab");
      expect(await focusInside()).toBe(true);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("settings and inventory Tabs expose a target for every aria-controls", async ({ page }) => {
    for (const path of ["/settings/outlets", "/inventory?view=katalog"]) {
      await page.goto(path);
      const tabs = await page.getByRole("tab").all();
      expect(tabs.length).toBeGreaterThan(0);
      for (const tab of tabs) {
        const controls = await tab.getAttribute("aria-controls");
        expect(controls).toBeTruthy();
        await expect(page.locator(`[id="${controls}"]`)).toHaveCount(1);
      }
    }
  });
});
