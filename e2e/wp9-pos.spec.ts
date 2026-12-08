import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { chooseOption } from "./support/ui-library";
import { E2E_CUSTOMERS, E2E_PARTS, E2E_SERVICES } from "./support/fixtures";
import {
  addPartLine,
  addServiceLine,
  selectCustomerAndVehicle,
  submitTransaction,
} from "./support/transactions";

test.describe.configure({ timeout: 90_000 });

test.describe("WP9 POS split-pane", () => {
  test.use({ storageState: authFile("owner") });

  test("adds service and part lines, edits values, removes a line, previews totals and pays", async ({
    page,
  }) => {
    await page.goto("/transactions/new");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);

    const cart = page.getByRole("region", { name: "Baris transaksi" });
    await expect(page.getByRole("tab", { name: "Suku cadang" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Jasa" })).toBeVisible();

    await addServiceLine(page, { name: E2E_SERVICES.oil.name });
    await expect(cart.getByLabel("Deskripsi jasa").last()).toHaveValue(E2E_SERVICES.oil.name);
    await expect(cart.getByLabel("Harga satuan").last()).toHaveValue("150000");

    await addPartLine(page, {
      sku: E2E_PARTS.oil.sku,
      name: E2E_PARTS.oil.name,
      quantity: "2",
      unitPrice: "90000",
      discount: "5000",
      reasonCode: "Promosi",
    });
    await expect(cart.getByText(E2E_PARTS.oil.name).first()).toBeVisible();
    await expect(page.getByText(/Rp 360\.750/).first()).toBeVisible();

    await page.getByRole("button", { name: "Hapus baris 1" }).click();
    await expect(cart.getByLabel("Deskripsi jasa")).toHaveCount(0);
    await expect(page.getByText(/Rp 194\.250/).first()).toBeVisible();

    const { invoice } = await submitTransaction(page);
    await expect(page.getByRole("heading", { name: invoice, level: 1 })).toBeVisible();
    await expect(page.getByText(E2E_PARTS.oil.name).first()).toBeVisible();
    await expect(page.getByText(E2E_SERVICES.oil.name)).toHaveCount(0);

    await page.getByRole("button", { name: "Tambah pembayaran" }).click();
    const paymentDialog = page.getByRole("dialog");
    await chooseOption(
      page,
      "Metode pembayaran",
      "Transfer",
      paymentDialog.getByLabel("Metode pembayaran"),
    );
    await paymentDialog.getByLabel("Nominal pembayaran").fill("100000");
    await paymentDialog.getByLabel("Referensi pembayaran").fill("REF-POS-E2E");
    await paymentDialog.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(page.getByText("Pembayaran berhasil dicatat.")).toBeVisible();
    await expect(page.getByText("REF-POS-E2E")).toBeVisible();
  });

  test("blocks an over-stock cart until a valid override reason is entered", async ({ page }) => {
    await page.goto("/transactions/new");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);
    await addPartLine(page, {
      sku: E2E_PARTS.filter.sku,
      name: E2E_PARTS.filter.name,
      quantity: "3",
    });

    await expect(page.getByText(/Stok kurang: tersedia 2, diminta 3/).first()).toBeVisible();
    const submit = page.getByRole("button", { name: "Simpan transaksi" });
    await expect(submit).toBeDisabled();

    await page.getByLabel("Alasan override stok").fill("pendek");
    await expect(submit).toBeDisabled();

    await page.getByLabel("Alasan override stok").fill("Override stok POS E2E disetujui pelanggan");
    await expect(submit).toBeEnabled();
  });
});

test.describe("WP9 POS split-pane cashier", () => {
  test.use({ storageState: authFile("cashier") });

  test("is keyboard reachable, stacks at 390, and keeps a sticky cart rail at 1440", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/transactions/new");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);

    const partsTab = page.getByRole("tab", { name: "Suku cadang" });
    const servicesTab = page.getByRole("tab", { name: "Jasa" });
    await partsTab.focus();
    await expect(partsTab).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(servicesTab).toBeFocused();

    await servicesTab.click();
    await expect(page.getByLabel("Cari katalog")).toBeVisible();
    await page
      .getByRole("button", { name: `Tambah ${E2E_SERVICES.tuneUp.name} ke keranjang` })
      .click();

    await partsTab.click();
    await page.getByLabel("Cari katalog").fill("TIDAK-ADA-E2E");
    await expect(page.getByText("Tidak ada hasil untuk pencarian ini.")).toBeVisible();
    await page.getByLabel("Cari katalog").fill(E2E_PARTS.oil.sku);
    await page.getByRole("button", { name: `Tambah ${E2E_PARTS.oil.name} ke keranjang` }).click();

    const cart = page.getByRole("region", { name: "Baris transaksi" });
    await expect(cart.getByText(E2E_PARTS.oil.name).first()).toBeVisible();
    await expect(cart.getByLabel("Harga satuan").last()).not.toBeEditable();
    await expect(page.getByLabel("Alasan override stok")).toHaveCount(0);
    await expect(page.getByLabel("Diskon transaksi")).toHaveCount(0);
    await expect(page.getByText("Harga dan diskon mengikuti katalog.")).toBeVisible();

    const narrowOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(narrowOverflow).toBe(false);

    const catalogueBox = await page
      .getByRole("heading", { name: "Katalog", level: 2 })
      .boundingBox();
    const cartBox = await cart.boundingBox();
    expect(catalogueBox).not.toBeNull();
    expect(cartBox).not.toBeNull();
    expect(catalogueBox!.y).toBeLessThan(cartBox!.y);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByRole("heading", { name: "Katalog", level: 2 })).toBeVisible();
    const wideOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(wideOverflow).toBe(false);

    const asidePosition = await page
      .getByRole("complementary", { name: "Keranjang dan pembayaran" })
      .evaluate((element) => getComputedStyle(element).position);
    expect(asidePosition).toBe("sticky");
  });
});
