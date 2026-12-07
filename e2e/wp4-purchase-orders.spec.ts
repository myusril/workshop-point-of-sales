import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { chooseOption } from "./support/ui-library";
import { createPurchaseOrder, createSupplier, uniqueSuffix } from "./support/purchasing";
import { E2E_PARTS } from "./support/fixtures";

test.describe.configure({ timeout: 90_000 });

test.describe("WP4 purchase orders and receiving", () => {
  test.use({ storageState: authFile("owner") });

  test("creates a final PO with exact live totals and finds it in the list", async ({ page }) => {
    const suffix = uniqueSuffix();
    const supplier = await createSupplier(page, { name: `PO Supplier ${suffix}` });

    await page.goto("/purchasing/purchase-orders/new");
    await chooseOption(page, "Supplier aktif", supplier.name);
    await page.getByLabel("Catatan PO").fill(`Restock E2E ${suffix}`);

    await chooseOption(
      page,
      "Suku cadang",
      `${E2E_PARTS.oil.sku} · ${E2E_PARTS.oil.name}`,
      page.getByLabel("Suku cadang").first(),
    );
    await page.getByLabel("Kuantitas").first().fill("4");
    await page.getByLabel("Harga pokok satuan").first().fill("65000");

    await page.getByRole("button", { name: "Tambah baris" }).click();
    await chooseOption(
      page,
      "Suku cadang",
      `${E2E_PARTS.filter.sku} · ${E2E_PARTS.filter.name}`,
      page.getByLabel("Suku cadang").nth(1),
    );
    await page.getByLabel("Kuantitas").nth(1).fill("6");
    await page.getByLabel("Harga pokok satuan").nth(1).fill("35000");

    await expect(page.getByText("Rp 260.000", { exact: true })).toBeVisible();
    await expect(page.getByText("Rp 210.000", { exact: true })).toBeVisible();
    await expect(page.getByText("Rp 470.000", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Simpan purchase order" }).click();
    await page.waitForURL(/\/purchasing\/purchase-orders\/[0-9a-f-]+\?notice=created/, {
      timeout: 20_000,
    });

    const poNumber = await page.getByRole("heading", { level: 1 }).innerText();
    expect(poNumber).toMatch(/^PO\/\d{6}\/\d{4}$/);
    await expect(page.getByText("Purchase order berhasil dibuat.")).toBeVisible();
    await expect(page.getByText("Dipesan", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Rp 470.000", { exact: true })).toBeVisible();
    await expect(page.getByText(/tidak dapat diubah/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Ubah" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Hapus" })).toHaveCount(0);

    await page.goto(`/purchasing/purchase-orders?q=${encodeURIComponent(poNumber)}`);
    const row = page.getByRole("row", { name: new RegExp(poNumber.replaceAll("/", "\\/")) });
    await expect(row).toBeVisible();
    await expect(row).toContainText(supplier.name);
    await expect(row).toContainText("Dipesan");
  });

  test("receives partially, rejects over-receive server-side, then completes", async ({ page }) => {
    const suffix = uniqueSuffix();
    const supplier = await createSupplier(page, { name: `Receive Supplier ${suffix}` });
    const order = await createPurchaseOrder(page, {
      supplierName: supplier.name,
      lines: [
        {
          sku: E2E_PARTS.oil.sku,
          name: E2E_PARTS.oil.name,
          quantity: "10",
          unitCost: "65000",
        },
      ],
    });

    await page.getByRole("button", { name: "Terima barang" }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Dipesan")).toBeVisible();
    await expect(dialog.getByText("10", { exact: true }).first()).toBeVisible();
    await dialog.getByLabel(new RegExp(`Kuantitas diterima ${E2E_PARTS.oil.sku}`)).fill("4");
    await dialog.getByRole("button", { name: "Simpan penerimaan" }).click();
    await expect(dialog).toBeHidden({ timeout: 20_000 });
    await expect(page.getByText("Penerimaan barang berhasil dicatat.")).toBeVisible();
    await expect(page.getByText("Diterima sebagian", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("0 dari 1 baris diterima")).toBeVisible();
    await expect(page.getByRole("row", { name: /GR\// })).toHaveCount(1);

    await page.getByRole("button", { name: "Terima barang" }).click();
    dialog = page.getByRole("dialog");
    const quantityInput = dialog.getByLabel(new RegExp(`Kuantitas diterima ${E2E_PARTS.oil.sku}`));
    await quantityInput.fill("7");
    await expect(dialog.getByText("Melebihi sisa 6.")).toBeVisible();
    await dialog.getByRole("button", { name: "Simpan penerimaan" }).click();
    await expect(dialog.getByText("Jumlah diterima melebihi sisa pesanan:")).toBeVisible();
    await expect(dialog.getByText(`${E2E_PARTS.oil.sku}: diminta 7, sisa 6.`)).toBeVisible();

    await quantityInput.fill("6");
    await dialog.getByRole("button", { name: "Simpan penerimaan" }).click();
    await expect(dialog).toBeHidden({ timeout: 20_000 });
    await expect(page.getByText("Diterima", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("1 dari 1 baris diterima")).toBeVisible();
    await expect(page.getByRole("button", { name: "Terima barang" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Catat utang supplier" })).toBeVisible();

    const receiptRows = page.getByRole("row", { name: /GR\// });
    await expect(receiptRows).toHaveCount(2);
    await expect(page.getByRole("heading", { level: 1, name: order.poNumber })).toBeVisible();
  });
});
