import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { chooseOption } from "./support/ui-library";
import { E2E_CUSTOMERS, E2E_PARTS } from "./support/fixtures";
import {
  addPartLine,
  createLabourTransaction,
  selectCustomerAndVehicle,
  submitTransaction,
} from "./support/transactions";

test.describe.configure({ timeout: 75_000 });

test.describe("WP3 payments and void", () => {
  test.use({ storageState: authFile("owner") });

  test("partial payment then cash settlement, with overpayment rejected", async ({ page }) => {
    await createLabourTransaction(page, {
      description: "Servis pembayaran E2E",
      unitPrice: "150000",
    });

    await page.getByRole("button", { name: "Tambah pembayaran" }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await chooseOption(
      page,
      "Metode pembayaran",
      "Transfer",
      dialog.getByLabel("Metode pembayaran"),
    );
    await dialog.getByLabel("Nominal pembayaran").fill("50000");
    await dialog.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(page.getByText("Pembayaran berhasil dicatat.")).toBeVisible();
    await expect(page.getByText("Dibayar sebagian")).toBeVisible();
    await expect(page.getByRole("row", { name: /Transfer/ })).toBeVisible();

    await page.getByRole("button", { name: "Tambah pembayaran" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nominal diterima").fill("150000");
    await expect(dialog.getByText(/Kembali: Rp 33\.500/)).toBeVisible();
    await dialog.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(page.getByText("Pembayaran berhasil dicatat.")).toBeVisible();
    await expect(page.getByText("Lunas").first()).toBeVisible();
    await expect(page.getByText(/Diterima Rp 150\.000 · Kembali Rp 33\.500/)).toBeVisible();
    await expect(page.getByText("Transaksi ini tidak memiliki sisa tagihan.")).toBeVisible();

    const overpay = await createLabourTransaction(page, {
      description: "Servis overpay E2E",
      unitPrice: "100000",
    });
    await page.getByRole("button", { name: "Tambah pembayaran" }).click();
    dialog = page.getByRole("dialog");
    await chooseOption(
      page,
      "Metode pembayaran",
      "Transfer",
      dialog.getByLabel("Metode pembayaran"),
    );
    await dialog.getByLabel("Nominal pembayaran").fill("200000");
    await dialog.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(dialog.getByText("Nominal pembayaran melebihi sisa tagihan.")).toBeVisible();
    await dialog.getByRole("button", { name: "Tutup" }).click();
    await page.goto(`/transactions/${overpay.id}`);
    await expect(page.getByText("Belum ada pembayaran.")).toBeVisible();
  });

  test("void requires a reason and refund fields, then reverses exactly once", async ({ page }) => {
    const { invoice } = await createLabourTransaction(page, {
      description: "Servis void E2E",
      unitPrice: "120000",
    });

    await page.getByRole("button", { name: "Tambah pembayaran" }).click();
    let dialog = page.getByRole("dialog");
    await chooseOption(page, "Metode pembayaran", "Tunai", dialog.getByLabel("Metode pembayaran"));
    await dialog.getByLabel("Nominal diterima").fill("150000");
    await dialog.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(page.getByText("Lunas").first()).toBeVisible();

    await page.getByRole("button", { name: "Batalkan transaksi" }).click();
    dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Pengembalian dana")).toBeVisible();
    await dialog.getByLabel("Alasan pembatalan").fill("Salah input pelanggan E2E");
    await chooseOption(
      page,
      "Metode pengembalian",
      "Transfer",
      dialog.getByLabel("Metode pengembalian"),
    );
    await dialog.getByLabel("Referensi pengembalian").fill("REF-VOID-E2E");
    await dialog.getByRole("button", { name: "Batalkan transaksi" }).click();
    await expect(page.getByText("Transaksi berhasil dibatalkan.")).toBeVisible();
    await expect(page.getByText(/Transaksi ini telah dibatalkan/)).toBeVisible();
    await expect(page.getByText("Tidak ada tagihan").first()).toBeVisible();
    await expect(page.getByText(/Metode pengembalian: Transfer/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Batalkan transaksi" })).toHaveCount(0);
    await expect(page.getByText("Dibatalkan").first()).toBeVisible();

    await page.goto(`/transactions?status=void&q=${encodeURIComponent(invoice)}`);
    await expect(
      page.getByRole("row", { name: new RegExp(invoice.replaceAll("/", "\\/")) }),
    ).toBeVisible();
    await page.goto(
      `/transactions?status=void&paymentStatus=paid&q=${encodeURIComponent(invoice)}`,
    );
    await expect(
      page.getByRole("row", { name: new RegExp(invoice.replaceAll("/", "\\/")) }),
    ).toBeVisible();
  });

  test("stock override allows negative stock and void restores the ledger", async ({ page }) => {
    await page.goto("/transactions/new");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);
    await addPartLine(page, {
      sku: E2E_PARTS.filter.sku,
      name: E2E_PARTS.filter.name,
      quantity: "3",
    });
    await page.getByRole("button", { name: "Hapus baris 1" }).click();
    await expect(page.getByText(/Stok kurang: tersedia 2, diminta 3/).first()).toBeVisible();
    await page.getByLabel("Alasan override stok").fill("Override stok E2E disetujui pelanggan");
    const { id } = await submitTransaction(page);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.getByRole("button", { name: "Batalkan transaksi" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Metode pengembalian")).toHaveCount(0);
    await dialog.getByLabel("Alasan pembatalan").fill("Koreksi override stok E2E");
    await dialog.getByRole("button", { name: "Batalkan transaksi" }).click();
    await expect(page.getByText("Transaksi berhasil dibatalkan.")).toBeVisible();
    await page.goto(`/transactions/${id}`);
    await expect(page.getByText("Tidak ada tagihan").first()).toBeVisible();

    await page.goto("/inventory?view=stok");
    const row = page.getByRole("row", { name: new RegExp(E2E_PARTS.filter.name) });
    await expect(row).toBeVisible();
    await expect(row).toContainText("2");
  });
});
