import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { E2E_PARTS } from "./support/fixtures";

test.describe("WP2 inventory", () => {
  test.use({ storageState: authFile("owner") });

  test("owner adjusts stock, history records it, and negative stock is rejected", async ({
    page,
  }) => {
    await page.goto("/inventory?view=stok");

    const oilRow = page.getByRole("row", { name: new RegExp(E2E_PARTS.oil.name) });
    await expect(oilRow).toBeVisible();
    await expect(oilRow).toContainText("10");

    await oilRow.getByRole("button", { name: "Sesuaikan" }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Perubahan stok").fill("5");
    await dialog.getByLabel("Harga pokok").fill("65000");
    await dialog.getByLabel("Alasan penyesuaian").fill("Koreksi stok E2E");
    await dialog.getByRole("button", { name: "Simpan penyesuaian" }).click();

    await expect(dialog.getByText(/Stok diperbarui menjadi 15/)).toBeVisible();
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(oilRow).toContainText("15");

    await oilRow.getByRole("button", { name: "Sesuaikan" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Perubahan stok").fill("-999");
    await dialog.getByLabel("Alasan penyesuaian").fill("Uji stok negatif");
    await dialog.getByRole("button", { name: "Simpan penyesuaian" }).click();
    await expect(dialog.getByText("Stok tidak mencukupi")).toBeVisible();
    await expect(oilRow).toContainText("15");
    await dialog.getByRole("button", { name: "Tutup" }).click();

    await oilRow.getByRole("button", { name: "Riwayat" }).click();
    const historyDialog = page.getByRole("dialog");
    await expect(historyDialog).toBeVisible();
    await expect(historyDialog.getByText("Penyesuaian")).toBeVisible();
    await expect(historyDialog.getByText("Koreksi stok E2E")).toBeVisible();
    await historyDialog.getByRole("button", { name: "Tutup" }).click();
  });

  test("low stock filter shows only parts below minimum", async ({ page }) => {
    await page.goto("/inventory?view=stok&lowStock=true");

    await expect(page.getByRole("row", { name: new RegExp(E2E_PARTS.filter.name) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(E2E_PARTS.oil.name) })).toHaveCount(0);
  });
});
