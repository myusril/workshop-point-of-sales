import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { E2E_CUSTOMERS } from "./support/fixtures";

test.describe("WP2 customers", () => {
  test.use({ storageState: authFile("owner") });

  test("owner searches, opens detail, and sees vehicles", async ({ page }) => {
    await page.goto("/customers");

    await expect(page.getByRole("heading", { name: "Pelanggan", level: 1 })).toBeVisible();

    await page.getByLabel("Cari pelanggan").fill(E2E_CUSTOMERS.jakarta.name);
    await page.getByLabel("Cari pelanggan").press("Enter");
    await page.waitForURL((url) => url.searchParams.get("q") === E2E_CUSTOMERS.jakarta.name);

    const customerLink = page.getByRole("link", { name: E2E_CUSTOMERS.jakarta.name });
    await expect(customerLink).toBeVisible();
    await customerLink.click();

    await expect(
      page.getByRole("heading", { name: E2E_CUSTOMERS.jakarta.name, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText(E2E_CUSTOMERS.jakarta.phone)).toBeVisible();
    await expect(page.getByText(E2E_CUSTOMERS.jakarta.normalizedPlate)).toBeVisible();
    await expect(page.getByRole("button", { name: "Tambah kendaraan" })).toBeVisible();
  });

  test("duplicate phone offers opening the existing customer", async ({ page }) => {
    await page.goto("/customers");

    const suffix = String(Date.now()).slice(-8);
    const phone = `0812${suffix}`;
    const name = `Pelanggan Duplikat ${suffix}`;

    await page.getByRole("button", { name: "Pelanggan baru" }).first().click();
    let dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Nama lengkap").fill(name);
    await dialog.getByLabel("Nomor telepon").fill(phone);
    await dialog.getByRole("button", { name: "Simpan pelanggan" }).click();

    await expect(page).toHaveURL(/\/customers\/[0-9a-f-]+\?notice=created/, {
      timeout: 15_000,
    });
    await expect(page.getByText("Pelanggan berhasil ditambahkan.")).toBeVisible();

    await page.goto("/customers");
    await page.getByRole("button", { name: "Pelanggan baru" }).first().click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nama lengkap").fill(`${name} Kedua`);
    await dialog.getByLabel("Nomor telepon").fill(phone);
    await dialog.getByRole("button", { name: "Simpan pelanggan" }).click();

    await expect(dialog.getByText(/Nomor telepon sudah terdaftar/)).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Buka pelanggan yang sudah ada" })).toBeVisible();
  });
});
