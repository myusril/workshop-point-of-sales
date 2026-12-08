import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { chooseOption, toggleTheme } from "./support/ui-library";
import { E2E_CUSTOMERS, E2E_MECHANICS, E2E_OUTLETS, E2E_PARTS } from "./support/fixtures";
import {
  E2E_BASE_URL,
  createLabourTransaction,
  fillLabourLine,
  selectCustomerAndVehicle,
  submitTransaction,
  switchOutlet,
} from "./support/transactions";

test.describe.configure({ timeout: 75_000 });

test.describe("WP3 transactions", () => {
  test.use({ storageState: authFile("owner") });

  test("owner creates a labour-only transaction and lists it", async ({ page }) => {
    const description = `Servis berkala E2E ${Date.now()}`;
    await page.goto("/transactions/new");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);
    await fillLabourLine(page, { description, unitPrice: "150000" });
    await page.getByLabel("Odometer (km)").fill("86000");
    await page.getByLabel("Catatan").fill("Catatan internal E2E");
    const { id, invoice } = await submitTransaction(page);

    await expect(page).toHaveURL(new RegExp(`/transactions/${id}\\?notice=created`));
    await expect(page.getByText("Transaksi berhasil disimpan.")).toBeVisible();
    await expect(page.getByRole("heading", { name: invoice, level: 1 })).toBeVisible();
    await expect(page.getByText(description)).toBeVisible();
    await expect(page.getByText("Servis berkala E2E", { exact: false })).toBeVisible();
    await expect(page.getByText(/Rp 150\.000/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Batalkan transaksi" })).toBeVisible();
    await expect(
      page.getByText("Transaksi final. Tidak ada kontrol ubah atau hapus baris."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Hapus baris/ })).toHaveCount(0);

    await page.setViewportSize({ width: 390, height: 844 });
    const detailOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(detailOverflow).toBe(false);
    const tableRegion = page.getByRole("region", { name: "Tabel yang dapat digulir" }).first();
    await tableRegion.focus();
    await expect(tableRegion).toBeFocused();
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto(`/transactions?q=${encodeURIComponent(invoice)}`);
    await expect(
      page.getByRole("row", { name: new RegExp(invoice.replaceAll("/", "\\/")) }),
    ).toBeVisible();
    await expect(page.getByText(E2E_CUSTOMERS.jakarta.name).first()).toBeVisible();

    await page.goto(`/transactions?q=${encodeURIComponent(`tidak-ada-${Date.now()}`)}`);
    await expect(page.getByText("Transaksi tidak ditemukan")).toBeVisible();

    await page.goto("/transactions?status=bukan-status");
    await expect(page.getByText(/Filter tidak valid/)).toBeVisible();
  });

  test("owner creates a parts-only transaction with stock availability", async ({ page }) => {
    await page.goto("/transactions/new");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);
    await page.getByRole("button", { name: "Tambah suku cadang" }).click();
    await page.getByLabel("Cari suku cadang").fill("TIDAK-ADA-E2E");
    await expect(page.getByText("Tidak ada hasil untuk pencarian ini.")).toBeVisible();
    await page.getByLabel("Cari suku cadang").fill(E2E_PARTS.oil.sku);
    await chooseOption(
      page,
      "Suku cadang",
      `${E2E_PARTS.oil.sku} · ${E2E_PARTS.oil.name}`,
      page.getByLabel("Suku cadang").last(),
    );
    await expect(page.getByText(/Tersedia/).last()).toBeVisible();
    await page.getByLabel("Kuantitas").last().fill("1");
    await page.getByRole("button", { name: "Hapus baris 1" }).click();
    const { invoice } = await submitTransaction(page);

    await expect(page.getByRole("heading", { name: invoice, level: 1 })).toBeVisible();
    await expect(page.getByText(E2E_PARTS.oil.name).first()).toBeVisible();
    await expect(page.getByText(`SKU ${E2E_PARTS.oil.sku}`)).toBeVisible();
    await expect(page.getByText("Belum dibayar").first()).toBeVisible();
  });

  test("owner creates a mixed transaction with an audited price override and discount", async ({
    page,
  }) => {
    await page.goto("/transactions/new");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);
    await fillLabourLine(page, { description: "Jasa ganti oli E2E", unitPrice: "50000" });
    await page.getByRole("button", { name: "Tambah suku cadang" }).click();
    await page.getByLabel("Cari suku cadang").fill("TIDAK-ADA-E2E");
    await expect(page.getByText("Tidak ada hasil untuk pencarian ini.")).toBeVisible();
    await page.getByLabel("Cari suku cadang").fill(E2E_PARTS.oil.sku);
    await chooseOption(
      page,
      "Suku cadang",
      `${E2E_PARTS.oil.sku} · ${E2E_PARTS.oil.name}`,
      page.getByLabel("Suku cadang").last(),
    );
    await page.getByLabel("Kuantitas").last().fill("1");
    await page.getByLabel("Harga satuan").last().fill("90000");
    await page.getByLabel("Diskon baris").last().fill("5000");
    await chooseOption(
      page,
      "Alasan override",
      "Promosi",
      page.getByRole("region", { name: "Baris transaksi" }).getByLabel("Alasan override").last(),
    );
    const { invoice } = await submitTransaction(page);

    await expect(page.getByRole("heading", { name: invoice, level: 1 })).toBeVisible();
    await expect(page.getByText("Jasa ganti oli E2E")).toBeVisible();
    await expect(page.getByText(E2E_PARTS.oil.name).first()).toBeVisible();
    await expect(page.getByText(/Rp 5\.000/).first()).toBeVisible();
  });

  test("thermal receipt 58/80 and PDF download use minimal content", async ({ page }) => {
    const { id, invoice } = await createLabourTransaction(page, {
      description: "Servis struk E2E",
      unitPrice: "175000",
    });

    await page.getByRole("link", { name: "Cetak 58 mm" }).click();
    await expect(page).toHaveURL(new RegExp(`/transactions/${id}/receipt\\?width=58`));
    const pageRules = await page.evaluate(() => {
      const rules: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules)) rules.push(rule.cssText);
        } catch {
          // Cross-origin stylesheets are not readable; none are used here.
        }
      }
      return rules.join("\n");
    });
    expect(pageRules).toContain("58mm 297mm");
    const receipt = page.locator("[data-print-root]");
    await expect(receipt).toBeVisible();
    const width58 = await receipt.evaluate((element) => element.getBoundingClientRect().width);
    await expect(receipt).toContainText(invoice);
    await expect(receipt).toContainText(E2E_CUSTOMERS.jakarta.name);
    await expect(receipt).toContainText(E2E_CUSTOMERS.jakarta.normalizedPlate);
    await expect(receipt).not.toContainText(E2E_CUSTOMERS.jakarta.phone);
    await expect(receipt).not.toContainText(E2E_CUSTOMERS.jakarta.email);
    await expect(receipt).not.toContainText(E2E_CUSTOMERS.jakarta.address);
    await expect(receipt).not.toContainText("Catatan internal E2E");

    await page.emulateMedia({ media: "print" });
    await expect(page.locator("aside").first()).toBeHidden();
    await page.emulateMedia({ media: "screen" });

    await page.getByRole("link", { name: "80 mm" }).click();
    await expect(page).toHaveURL(new RegExp(`/transactions/${id}/receipt\\?width=80`));
    const receipt80 = page.locator("[data-print-root]");
    await expect(receipt80).toBeVisible();
    const width80 = await receipt80.evaluate((element) => element.getBoundingClientRect().width);
    expect(width80).toBeGreaterThan(width58 * 1.3);

    await page.goto(`/transactions/${id}`);
    const pdfHref = await page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href");
    expect(pdfHref).toBeTruthy();
    const download = await page.request.get(pdfHref!);
    expect(download.status()).toBe(200);
    expect(download.headers()["content-type"]).toContain("application/pdf");
    expect(download.headers()["cache-control"]).toContain("no-store");
  });

  test("loading, empty and invalid filter states render", async ({ page }) => {
    await page.route("**/transactions*", async (route) => {
      if (route.request().url().includes("_rsc")) {
        await new Promise((resolve) => setTimeout(resolve, 1_200));
      }
      await route.continue();
    });
    await page.goto("/dashboard");
    await page
      .getByRole("navigation", { name: "Navigasi utama" })
      .getByRole("link", { name: "Transaksi", exact: true })
      .click();
    await expect(page.getByText("Memuat transaksi…")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Transaksi", level: 1 })).toBeVisible();
    await page.unroute("**/transactions*");

    await page.goto("/transactions?q=NO-SUCH-TRANSACTION-E2E");
    await expect(page.getByText("Transaksi tidak ditemukan")).toBeVisible();

    await page.goto("/transactions?status=invalid");
    await expect(page.getByText(/Filter tidak valid/).first()).toBeVisible();
  });

  test("list is usable at 1440 and 390 in light and dark themes", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/transactions");
    await expect(page.getByRole("heading", { name: "Transaksi", level: 1 })).toBeVisible();

    await toggleTheme(page);
    await expect(page.locator("html")).toHaveClass(/dark/);
    const wideOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(wideOverflow).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("heading", { name: "Transaksi", level: 1 })).toBeVisible();
    const narrowOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(narrowOverflow).toBe(false);
  });
});

test.describe("WP3 cashier guard", () => {
  test.use({ storageState: authFile("cashier") });

  test("cashier creates a transaction but cannot void or override", async ({ page }) => {
    await page.goto("/transactions/new");
    await expect(
      page
        .getByRole("navigation", { name: "Navigasi utama" })
        .getByRole("link", { name: "Transaksi", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Alasan override stok")).toHaveCount(0);
    await expect(page.getByLabel("Diskon transaksi")).toHaveCount(0);
    await expect(page.getByText("Harga dan diskon mengikuti katalog.")).toBeVisible();

    const { invoice } = await createLabourTransaction(page, {
      description: "Servis kasir E2E",
      unitPrice: "90000",
    });
    await expect(page.getByRole("heading", { name: invoice, level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Batalkan transaksi" })).toHaveCount(0);
    await page.getByRole("button", { name: "Tambah pembayaran" }).click();
    const paymentDialog = page.getByRole("dialog");
    await chooseOption(
      page,
      "Metode pembayaran",
      "Transfer",
      paymentDialog.getByLabel("Metode pembayaran"),
    );
    await paymentDialog.getByLabel("Nominal pembayaran").fill("50000");
    await paymentDialog.getByLabel("Referensi pembayaran").fill("REF-KASIR-E2E");
    await paymentDialog.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(page.getByText("Pembayaran berhasil dicatat.")).toBeVisible();
    await expect(page.getByText("REF-KASIR-E2E")).toBeVisible();
  });
});

test.describe("WP3 mechanic guard", () => {
  test.use({ storageState: authFile("mechanic") });

  test("mechanic sees only assigned labour and no financial pages", async ({ page, browser }) => {
    await page.goto("/dashboard");
    await expect(
      page
        .getByRole("navigation", { name: "Navigasi utama" })
        .getByRole("link", { name: "Transaksi", exact: true }),
    ).toHaveCount(0);

    const ownerContext = await browser.newContext({
      storageState: authFile("owner"),
      baseURL: E2E_BASE_URL,
    });
    const ownerPage = await ownerContext.newPage();
    await switchOutlet(ownerPage, E2E_OUTLETS.bandung);
    const description = `Servis mekanik E2E ${Date.now()}`;
    const { id, invoice } = await createLabourTransaction(ownerPage, {
      customerName: E2E_CUSTOMERS.bandung.name,
      description,
      unitPrice: "125000",
      mechanic: E2E_MECHANICS.bandung,
    });
    await ownerContext.close();

    await page.goto(`/transactions/${id}`);
    await expect(page.getByRole("heading", { name: invoice, level: 1 })).toBeVisible();
    await expect(page.getByText(description)).toBeVisible();
    await expect(page.getByText(E2E_CUSTOMERS.bandung.normalizedPlate)).toBeVisible();
    await expect(page.getByText("Total", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Pembayaran", { exact: true })).toHaveCount(0);
    await expect(page.getByText(E2E_CUSTOMERS.bandung.name)).toHaveCount(0);

    await page.goto("/transactions");
    await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();
    await page.goto("/transactions/new");
    await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();

    await page.goto("/customers");
    await page.getByLabel("Cari pelanggan").fill(E2E_CUSTOMERS.bandung.name);
    await page.getByRole("button", { name: "Cari", exact: true }).click();
    await page.getByRole("link", { name: E2E_CUSTOMERS.bandung.name }).click();
    await expect(page.getByRole("link", { name: /Riwayat servis/ })).toHaveCount(0);
  });
});
