import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";

/**
 * Service-catalogue settings and POS read path. Each test creates a unique,
 * synthetic service so repeated runs against a reused database do not collide
 * and the shared `E2E_SERVICES` POS fixtures stay untouched.
 */
function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

test.describe("WP9 services — owner lifecycle", () => {
  test.use({ storageState: authFile("owner") });

  test("creates, rejects a duplicate name, edits price, deactivates, hides from POS, and reactivates", async ({
    page,
  }) => {
    const serviceName = uniqueName("Jasa E2E");

    await page.goto("/settings/services");

    await page.getByRole("button", { name: "Jasa baru" }).first().click();
    let dialog = page.getByRole("dialog", { name: "Jasa baru" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Nama jasa").fill(serviceName);
    await dialog.getByLabel("Harga default").fill("175000");
    await dialog.getByLabel("Urutan tampil").fill("90");
    await dialog.getByRole("button", { name: "Simpan jasa" }).click();

    await expect(page).toHaveURL(/\/settings\/services\?notice=created/, { timeout: 15_000 });
    await expect(page.getByText("Jasa berhasil ditambahkan.")).toBeVisible();

    let row = page.getByRole("row", { name: new RegExp(serviceName) });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Rp 175.000");

    await page.getByRole("button", { name: "Jasa baru" }).first().click();
    dialog = page.getByRole("dialog", { name: "Jasa baru" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Nama jasa").fill(serviceName);
    await dialog.getByLabel("Harga default").fill("180000");
    await dialog.getByRole("button", { name: "Simpan jasa" }).click();

    await expect(dialog.getByText("Nama jasa sudah digunakan.").first()).toBeVisible();
    await expect(dialog.getByLabel("Nama jasa")).toHaveAttribute("aria-invalid", "true");
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(dialog).toBeHidden();

    row = page.getByRole("row", { name: new RegExp(serviceName) });
    await row.getByRole("button", { name: "Ubah" }).click();
    dialog = page.getByRole("dialog", { name: "Ubah jasa" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Nama jasa")).toHaveValue(serviceName);
    await dialog.getByLabel("Harga default").fill("200000");
    await dialog.getByRole("button", { name: "Simpan jasa" }).click();

    await expect(page).toHaveURL(/\/settings\/services\?notice=updated/, { timeout: 15_000 });
    await expect(page.getByText("Data jasa diperbarui.")).toBeVisible();
    row = page.getByRole("row", { name: new RegExp(serviceName) });
    await expect(row).toContainText("Rp 200.000");

    await row.getByRole("button", { name: "Nonaktifkan" }).click();
    let confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Nonaktifkan jasa" }).click();
    await expect(confirm).toBeHidden();
    row = page.getByRole("row", { name: new RegExp(serviceName) });
    await expect(row.getByText("Nonaktif", { exact: true })).toBeVisible();

    await page.goto("/transactions/new");
    await page.getByRole("tab", { name: "Jasa" }).click();
    await page.getByLabel("Cari katalog").fill(serviceName);
    await expect(page.getByText("Tidak ada hasil untuk pencarian ini.").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: `Tambah ${serviceName} ke keranjang` }),
    ).toHaveCount(0);

    await page.goto("/settings/services");
    row = page.getByRole("row", { name: new RegExp(serviceName) });
    await row.getByRole("button", { name: "Aktifkan" }).click();
    confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Aktifkan jasa" }).click();
    await expect(confirm).toBeHidden();
    row = page.getByRole("row", { name: new RegExp(serviceName) });
    await expect(row.getByText("Aktif", { exact: true })).toBeVisible();

    await page.goto("/transactions/new");
    await page.getByRole("tab", { name: "Jasa" }).click();
    await page.getByLabel("Cari katalog").fill(serviceName);
    await expect(
      page.getByRole("button", { name: `Tambah ${serviceName} ke keranjang` }),
    ).toBeVisible();
  });
});

test.describe("WP9 services — admin", () => {
  test.use({ storageState: authFile("admin") });

  test("admin can create a global service", async ({ page }) => {
    const serviceName = uniqueName("Jasa Admin E2E");

    await page.goto("/settings/services");
    await page.getByRole("button", { name: "Jasa baru" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Jasa baru" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Nama jasa").fill(serviceName);
    await dialog.getByLabel("Harga default").fill("125000");
    await dialog.getByLabel("Urutan tampil").fill("95");
    await dialog.getByRole("button", { name: "Simpan jasa" }).click();

    await expect(page).toHaveURL(/\/settings\/services\?notice=created/, { timeout: 15_000 });
    await expect(page.getByRole("row", { name: new RegExp(serviceName) })).toBeVisible();
  });
});

test.describe("WP9 services — cashier", () => {
  test.use({ storageState: authFile("cashier") });

  test("cashier cannot reach service settings", async ({ page }) => {
    await page.goto("/settings/services");
    await expect(page.getByRole("heading", { name: "Akses ditolak", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Jasa baru" })).toHaveCount(0);
  });
});

test.describe("WP9 services — mechanic", () => {
  test.use({ storageState: authFile("mechanic") });

  test("mechanic cannot reach service settings", async ({ page }) => {
    await page.goto("/settings/services");
    await expect(page.getByRole("heading", { name: "Akses ditolak", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Jasa baru" })).toHaveCount(0);
  });
});
