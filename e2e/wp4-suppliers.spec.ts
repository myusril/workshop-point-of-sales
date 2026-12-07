import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { createSupplier, uniqueSuffix } from "./support/purchasing";

test.describe.configure({ timeout: 75_000 });

test.describe("WP4 suppliers", () => {
  test.describe("owner", () => {
    test.use({ storageState: authFile("owner") });

    test("creates, edits, and deactivates a supplier with unique-name and status filters", async ({
      page,
    }) => {
      const suffix = uniqueSuffix();
      const name = `Supplier E2E ${suffix}`;

      await page.goto("/purchasing/suppliers");
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Supplier",
          exact: true,
        }),
      ).toBeVisible();

      const supplier = await createSupplier(page, {
        name,
        contactName: `Kontak ${suffix}`,
        phone: "+62 812 0000 0000",
        email: `supplier.${suffix}@example.com`,
      });
      await expect(page.getByText("Supplier berhasil ditambahkan.")).toBeVisible();

      await page.goto("/purchasing/suppliers/new");
      await page.getByLabel("Nama supplier").fill(name);
      await page.getByRole("button", { name: "Simpan supplier" }).click();
      await expect(
        page.getByText("Nama supplier sudah dipakai pada outlet ini.").first(),
      ).toBeVisible();
      await expect(page).toHaveURL(/\/purchasing\/suppliers\/new$/);

      await page.goto(`/purchasing/suppliers/${supplier.id}`);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(page.getByText(`Kontak ${suffix}`)).toBeVisible();
      await page.getByLabel("Nama kontak").fill(`Kontak Ubah ${suffix}`);
      await page.getByLabel("Telepon").fill("+62 813 1111 2222");
      await page.getByRole("button", { name: "Simpan perubahan" }).click();
      await expect(page.getByText("Supplier berhasil diperbarui.")).toBeVisible();
      await expect(page.getByText(`Kontak Ubah ${suffix}`).first()).toBeVisible();

      await page.getByRole("button", { name: "Nonaktifkan supplier" }).click();
      let dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      const deactivateTrigger = page.getByRole("button", { name: "Nonaktifkan supplier" });
      await expect(deactivateTrigger).toBeFocused();
      await deactivateTrigger.click();
      dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Nonaktifkan supplier" }).click();
      await expect(page.getByText("Supplier ini nonaktif.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Nonaktifkan supplier" })).toHaveCount(0);

      await page.goto(`/purchasing/suppliers?status=inactive&q=${encodeURIComponent(name)}`);
      const row = page.getByRole("row", { name: new RegExp(name) });
      await expect(row).toBeVisible();
      await expect(row).toContainText("Nonaktif");
    });

    test("purchasing pages fit 390 and 1440 in light and dark", async ({ page }) => {
      const pages = [
        { path: "/purchasing/suppliers", heading: "Supplier" },
        { path: "/purchasing/purchase-orders", heading: "Purchase Order" },
        { path: "/purchasing/payables", heading: "Utang Usaha" },
        { path: "/purchasing/aging", heading: "Aging Utang Usaha" },
      ];

      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        for (const dark of [false, true]) {
          await page.goto("/dashboard");
          const isDark = await page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          );
          if (isDark !== dark) {
            await page.getByRole("button", { name: "Ganti tema terang atau gelap" }).click();
          }
          expect(
            await page.evaluate(() => document.documentElement.classList.contains("dark")),
          ).toBe(dark);

          for (const entry of pages) {
            await page.goto(entry.path);
            await expect(
              page.getByRole("heading", { level: 1, name: entry.heading }),
            ).toBeVisible();
            const overflow = await page.evaluate(
              () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            );
            expect(overflow).toBeLessThanOrEqual(1);
          }
        }
      }
    });
  });

  test.describe("cashier", () => {
    test.use({ storageState: authFile("cashier") });

    test("cannot see purchasing navigation or open purchasing URLs", async ({ page }) => {
      await page.goto("/dashboard");
      const navigation = page.getByRole("navigation", { name: "Navigasi utama" });
      await expect(navigation.getByRole("link", { name: "Supplier", exact: true })).toHaveCount(0);
      await expect(navigation.getByText("Pembelian", { exact: true })).toHaveCount(0);

      for (const path of [
        "/purchasing/suppliers",
        "/purchasing/purchase-orders",
        "/purchasing/payables",
        "/purchasing/aging",
      ]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: "Akses ditolak" })).toBeVisible();
      }
    });
  });
});
