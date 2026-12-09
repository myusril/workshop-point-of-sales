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

    await trigger.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute("data-side", "bottom");

    const options = menu.getByRole("menuitemcheckbox");
    expect(await options.count()).toBeGreaterThan(1);
    const checkedStates = await options.evaluateAll((items) =>
      items.map((item) => item.getAttribute("aria-checked")),
    );
    expect(checkedStates.filter((state) => state === "true")).toHaveLength(1);

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(menu).toBeVisible();
    const unchecked = menu.getByRole("menuitemcheckbox", { checked: false }).first();
    const targetName = (await unchecked.innerText()).replace(/^\S+\s+/, "").trim();
    await unchecked.click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Ganti outlet" })).toContainText(targetName);

    const header = page.getByRole("banner");
    await expect(header.getByRole("combobox", { name: "Ganti outlet" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Terapkan outlet" })).toHaveCount(0);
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

  test("dashboard banner shows the welcome heading, local illustration, and actions responsively", async ({
    page,
  }) => {
    for (const width of [1440, 390] as const) {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/dashboard");

        expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
          colorScheme === "dark",
        );
        await expect(page.getByRole("heading", { level: 1, name: "Dasbor" })).toHaveCount(1);
        await expect(page.getByRole("heading", { level: 1, name: "Dasbor" })).toHaveClass(
          /sr-only/,
        );
        await expect(page.locator("[data-slot='page-header']")).toHaveCount(0);
        const heading = page.getByRole("heading", {
          level: 2,
          name: /Selamat datang, Owner E2E/,
        });
        await expect(heading).toBeVisible();

        const illustration = page.locator(
          '#main-content img[src="/illustrations/dashboard-welcome.svg"]',
        );
        await illustration.scrollIntoViewIfNeeded();
        await expect(illustration).toBeVisible();
        await expect(illustration).toHaveAttribute("alt", "");
        expect(
          await illustration.evaluate((image) => (image as HTMLImageElement).naturalWidth),
        ).toBeGreaterThan(0);

        await expect(
          page.getByRole("main").getByRole("link", { name: "Transaksi baru" }).first(),
        ).toBeVisible();
        await expect(page.getByRole("banner").getByText("Transaksi baru")).toHaveCount(0);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow).toBeLessThanOrEqual(0);
      }
    }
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
