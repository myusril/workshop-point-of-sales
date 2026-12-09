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

  test("inventory Tabs expose a target for every aria-controls", async ({ page }) => {
    for (const path of ["/inventory?view=katalog", "/inventory?view=stok"]) {
      await page.goto(path);
      // The route streams its loading boundary; wait for the Tabs control
      // before reading the full tab list.
      await expect(page.getByRole("tab").first()).toBeVisible();
      const tabs = await page.getByRole("tab").all();
      expect(tabs.length).toBeGreaterThan(0);
      for (const tab of tabs) {
        const controls = await tab.getAttribute("aria-controls");
        expect(controls).toBeTruthy();
        await expect(page.locator(`[id="${controls}"]`)).toHaveCount(1);
      }
    }
  });

  test("settings routes use only the sidebar navigation at 390 and 1440", async ({ page }) => {
    const routes = [
      { path: "/settings/outlets", label: "Outlet" },
      { path: "/settings/staff", label: "Staf" },
      { path: "/settings/mechanics", label: "Mekanik" },
      { path: "/settings/services", label: "Jasa" },
    ];

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of routes) {
        await page.goto(route.path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByRole("tab"), `${route.path} has a settings tab strip`).toHaveCount(
          0,
        );
        await expect(page.getByRole("tablist")).toHaveCount(0);

        if (viewport.width < 768) {
          await page
            .getByRole("banner")
            .getByRole("button", { name: "Buka atau tutup navigasi" })
            .click();
          await expect(page.getByRole("dialog")).toBeVisible();
        }

        const nav = page.getByRole("navigation", { name: "Navigasi utama" });
        await expect(nav.getByRole("link", { name: route.label, exact: true })).toHaveAttribute(
          "aria-current",
          "page",
        );
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
          `${route.path} overflows at ${viewport.width}`,
        ).toBe(true);

        if (viewport.width < 768) await page.keyboard.press("Escape");
      }
    }

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings\/outlets$/);
  });
});
