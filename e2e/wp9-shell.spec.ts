import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";

test.describe("WP9 shadcn shell and unDraw parity", () => {
  test.use({ storageState: authFile("owner") });

  test("TeamSwitcher opens from the keyboard, marks the active outlet, and switches outlet", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");

    const trigger = page.getByRole("button", { name: "Ganti outlet" });
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-busy", "false");
    await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(trigger.locator("svg.lucide-building-2")).toHaveCount(1);
    await expect(trigger.locator("svg.lucide-chevrons-up-down")).toHaveCount(1);

    await trigger.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute("data-side", "right");
    await expect(menu).toHaveAttribute("data-align", "start");

    const options = menu.getByRole("menuitemcheckbox");
    expect(await options.count()).toBeGreaterThan(1);
    const checkedStates = await options.evaluateAll((items) =>
      items.map((item) => item.getAttribute("aria-checked")),
    );
    expect(checkedStates.filter((state) => state === "true")).toHaveLength(1);
    await expect(options.locator("svg.lucide-building-2")).toHaveCount(await options.count());

    const activeOption = menu.getByRole("menuitemcheckbox", { checked: true });
    await expect(activeOption.locator("svg.lucide-check")).toBeVisible();
    await expect(activeOption.locator("span.border")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");

    await trigger.click();
    await expect(menu).toBeVisible();
    const unchecked = menu.getByRole("menuitemcheckbox", { checked: false }).first();
    const targetName = await unchecked.getAttribute("aria-label");
    expect(targetName).toBeTruthy();
    await unchecked.focus();
    await page.keyboard.press("Enter");

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Ganti outlet" })).toContainText(targetName!);

    const header = page.getByRole("banner");
    await expect(header.getByRole("combobox", { name: "Ganti outlet" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Terapkan outlet" })).toHaveCount(0);
  });

  test("TeamSwitcher opens right on desktop and bottom in the mobile Sheet without clipping", async ({
    page,
  }) => {
    for (const { width, side } of [
      { width: 1440, side: "right" },
      { width: 1024, side: "right" },
      { width: 768, side: "right" },
      { width: 390, side: "bottom" },
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/dashboard");

      let trigger = page.getByRole("button", { name: "Ganti outlet" });
      if (width < 768) {
        await page
          .getByRole("banner")
          .getByRole("button", { name: "Buka atau tutup navigasi" })
          .click();
        trigger = page.getByRole("dialog").getByRole("button", { name: "Ganti outlet" });
      }
      await expect(trigger).toBeVisible();
      const triggerBox = await trigger.boundingBox();
      await trigger.click();

      const menu = page.getByRole("menu");
      await expect(menu).toBeVisible();
      await expect(menu).toHaveAttribute("data-side", side);
      await expect(menu).toHaveAttribute("data-align", "start");
      await menu.evaluate(async (element) => {
        await Promise.all(element.getAnimations().map((animation) => animation.finished));
      });

      const menuBox = await menu.boundingBox();
      expect(triggerBox).not.toBeNull();
      expect(menuBox).not.toBeNull();
      expect(menuBox!.x).toBeGreaterThanOrEqual(0);
      expect(menuBox!.y).toBeGreaterThanOrEqual(0);
      expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(width + 0.5);
      expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(900 + 0.5);
      if (triggerBox!.width >= 224) {
        expect(Math.abs(menuBox!.width - triggerBox!.width)).toBeLessThanOrEqual(1);
      }

      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
      if (width < 768) {
        await page.keyboard.press("Escape");
      }
    }
  });

  test("NavUser opens to the right on desktop and the bottom on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");

    const userButton = page.getByRole("button", { name: "Menu pengguna" });
    await userButton.click();
    const desktopMenu = page.getByRole("menu");
    await expect(desktopMenu).toBeVisible();
    await expect(desktopMenu).toHaveAttribute("data-side", "right");
    await expect(
      desktopMenu.getByRole("menuitem", { name: "Ganti tema terang atau gelap" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(desktopMenu).toBeHidden();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const navTrigger = page.getByRole("banner").getByRole("button", {
      name: "Buka atau tutup navigasi",
    });
    await navTrigger.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Menu pengguna" }).click();
    const mobileMenu = page.getByRole("menu");
    await expect(mobileMenu).toBeVisible();
    // The docs preset is side="bottom" on mobile; Radix flips it when the
    // footer trigger has no room below, so the resolved side may be top.
    await expect(mobileMenu).toHaveAttribute("data-side", /^(bottom|top)$/);
    await expect(mobileMenu).toHaveAttribute("data-align", "end");
    await page.keyboard.press("Escape");
    await expect(mobileMenu).toBeHidden();
  });

  test("dashboard uses a compact performance header without the marketing banner", async ({
    page,
  }) => {
    for (const width of [1440, 390] as const) {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/dashboard");
        await page.waitForLoadState("networkidle");

        expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
          colorScheme === "dark",
        );

        const heading = page.getByRole("heading", { level: 1, name: "Dasbor" });
        await expect(heading).toHaveCount(1);
        await expect(heading).toBeVisible();
        await expect(heading).not.toHaveClass(/sr-only/);
        const headingBox = await heading.boundingBox();
        expect(headingBox?.height ?? 0).toBeGreaterThan(16);

        await expect(
          page.getByText("Statistik dan performa outlet aktif. Ganti outlet dari sidebar.", {
            exact: true,
          }),
        ).toHaveCount(0);
        await expect(page.getByText("Perlu perhatian", { exact: true })).toBeVisible();
        await expect(page.getByText(/\d{2} \w{3} \d{4}/).first()).toBeVisible();
        await expect(page.locator("[data-slot='dashboard-today']")).toBeVisible();

        await expect(page.locator("[data-slot='page-header']")).toHaveCount(0);
        await expect(page.getByRole("heading", { name: /Selamat datang/ })).toHaveCount(0);
        await expect(page.getByText("Konteks outlet", { exact: true })).toHaveCount(0);
        await expect(page.getByText("Detail outlet", { exact: true })).toHaveCount(0);
        await expect(page.getByText("Fondasi aktif", { exact: true })).toHaveCount(0);
        await expect(
          page.locator('#main-content img[src="/illustrations/dashboard-welcome.svg"]'),
        ).toHaveCount(0);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      }
    }
  });

  test("Aging Utang has one canonical sidebar entry under Pembelian", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");

    const navigation = page.getByRole("navigation", { name: "Navigasi utama" });
    const groups = navigation.locator('[data-slot="sidebar-group"]');
    const reportsGroup = groups.filter({ hasText: "Laporan" });
    const purchasingGroup = groups.filter({ hasText: "Pembelian" });
    const agingLink = navigation.getByRole("link", { name: "Aging Utang", exact: true });

    await expect(reportsGroup).toHaveCount(1);
    await expect(purchasingGroup).toHaveCount(1);
    await expect(agingLink).toHaveCount(1);
    await expect(agingLink).toHaveAttribute("href", "/purchasing/aging");
    await expect(purchasingGroup.locator('a[href="/purchasing/aging"]')).toHaveCount(1);
    await expect(reportsGroup.locator('a[href="/purchasing/aging"]')).toHaveCount(0);

    await agingLink.click();
    await expect(page).toHaveURL(/\/purchasing\/aging$/);
    await expect(
      navigation.getByRole("link", { name: "Aging Utang", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const breadcrumb = page.getByRole("navigation", { name: "Jejak navigasi" });
    await expect(breadcrumb.getByText("Pembelian", { exact: true })).toBeVisible();
    await expect(breadcrumb.getByText("Aging Utang", { exact: true })).toBeVisible();

    const sidebar = page.locator('[data-slot="sidebar"][data-state]');
    const trigger = page.getByRole("banner").getByRole("button", {
      name: "Buka atau tutup navigasi",
    });
    await trigger.click();
    await expect(sidebar).toHaveAttribute("data-state", "collapsed");
    await expect(navigation.getByRole("link", { name: "Aging Utang", exact: true })).toHaveCount(1);
    await expect(
      navigation.getByRole("link", { name: "Aging Utang", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await trigger.click();
    await expect(sidebar).toHaveAttribute("data-state", "expanded");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    const mobileTrigger = page.getByRole("banner").getByRole("button", {
      name: "Buka atau tutup navigasi",
    });
    await mobileTrigger.click();
    let sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    const mobileNavigation = sheet.getByRole("navigation", { name: "Navigasi utama" });
    const mobileGroups = mobileNavigation.locator('[data-slot="sidebar-group"]');
    const mobileAgingLink = mobileNavigation.getByRole("link", {
      name: "Aging Utang",
      exact: true,
    });

    await expect(mobileAgingLink).toHaveCount(1);
    await expect(mobileNavigation.locator('a[href="/purchasing/aging"]')).toHaveCount(1);
    await expect(
      mobileGroups.filter({ hasText: "Laporan" }).locator('a[href="/purchasing/aging"]'),
    ).toHaveCount(0);
    await expect(
      mobileGroups.filter({ hasText: "Pembelian" }).getByRole("link", {
        name: "Aging Utang",
        exact: true,
      }),
    ).toHaveCount(1);

    await mobileAgingLink.click();
    await expect(page).toHaveURL(/\/purchasing\/aging$/);
    await expect(page.getByRole("heading", { level: 1, name: "Aging Utang Usaha" })).toBeVisible();
    await expect(sheet).toBeHidden();
    await mobileTrigger.click();
    sheet = page.getByRole("dialog");
    await expect(
      sheet.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
        name: "Aging Utang",
        exact: true,
      }),
    ).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/reports");
    await expect(page.locator('main a[href="/purchasing/aging"]')).toHaveCount(1);
    await page.goto("/purchasing/payables");
    await expect(
      page.getByRole("main").getByRole("link", { name: "Aging Utang Usaha", exact: true }),
    ).toHaveAttribute("href", "/purchasing/aging");
  });

  test("local unDraw assets render without an external illustration request", async ({ page }) => {
    const externalRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("undraw.co")) externalRequests.push(request.url());
    });

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/login");
    const loginIllustration = page.locator('main img[src="/illustrations/login-workshop.svg"]');
    await loginIllustration.scrollIntoViewIfNeeded();
    await expect(loginIllustration).toBeVisible();
    await expect(loginIllustration).toHaveAttribute("alt", "");
    expect(
      await loginIllustration.evaluate((image) => (image as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);

    await page.goto("/customers?q=wp9-no-such-customer");
    const emptyIllustration = page.locator(
      '#main-content img[src="/illustrations/no-results-search.svg"]',
    );
    await expect(emptyIllustration).toBeVisible();
    await expect(emptyIllustration).toHaveAttribute("alt", "");
    expect(
      await emptyIllustration.evaluate((image) => (image as HTMLImageElement).naturalWidth),
    ).toBeGreaterThan(0);

    expect(externalRequests).toEqual([]);
  });
});
