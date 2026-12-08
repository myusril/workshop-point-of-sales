import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { chooseOption } from "./support/ui-library";
import { E2E_CUSTOMERS, E2E_PARTS, E2E_SERVICES } from "./support/fixtures";
import {
  addPartLine,
  addServiceLine,
  E2E_BASE_URL,
  selectCustomerAndVehicle,
  submitTransaction,
} from "./support/transactions";

test.describe.configure({ timeout: 90_000 });

test.describe("WP9 POS split-pane", () => {
  test.use({ storageState: authFile("owner") });

  test("adds service and part lines, edits values, removes a line, previews totals and pays", async ({
    page,
  }) => {
    await page.goto("/pos");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);

    const cart = page.getByRole("region", { name: "Baris transaksi" });
    await expect(page.getByRole("tab", { name: "Sparepart" })).toBeVisible();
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
    await page.goto("/pos");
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
    await page.goto("/pos");
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);

    const partsTab = page.getByRole("tab", { name: "Sparepart" });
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

test.describe("WP10 POS card catalogue", () => {
  test.use({ storageState: authFile("owner") });

  test("serves creation at /pos and redirects the legacy /transactions/new route", async ({
    page,
  }) => {
    await page.goto("/pos");
    const cookieHeader = (await page.context().cookies())
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
    const legacy = await fetch(`${E2E_BASE_URL}/transactions/new`, {
      redirect: "manual",
      headers: { cookie: cookieHeader },
    });
    expect([307, 308]).toContain(legacy.status);
    expect(legacy.headers.get("location")).toMatch(/\/pos$/);

    await page.goto("/transactions/new");
    await expect(page).toHaveURL(/\/pos$/);
    await expect(page.getByRole("heading", { level: 1, name: "POS" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Kembali ke daftar transaksi" })).toHaveCount(0);
    await expect(
      page
        .getByRole("navigation", { name: "Navigasi utama" })
        .getByRole("link", { name: "POS", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("banner")).toContainText("POS");
  });

  test("renders 2/4-column cards with 44px add controls and no overflow at 390/1440 in light/dark", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });

      for (const width of [390, 1440] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/pos");

        const partsGrid = page
          .getByRole("tabpanel", { name: "Sparepart" })
          .locator('[data-catalogue="parts"]');
        await expect(partsGrid).toBeVisible();
        expect(
          await partsGrid.evaluate(
            (grid) => getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length,
          ),
        ).toBe(width === 390 ? 2 : 4);

        const partAdd = page.getByRole("button", {
          name: `Tambah ${E2E_PARTS.oil.name} ke keranjang`,
        });
        await expect(partAdd).toBeVisible();
        const partBox = await partAdd.boundingBox();
        expect(partBox).not.toBeNull();
        expect(partBox!.height).toBeGreaterThanOrEqual(44);
        await expect(page.getByText(E2E_PARTS.oil.sku).first()).toBeVisible();
        await expect(page.getByText(/Tersedia \d+ botol|Stok habis/).first()).toBeVisible();

        await page.getByRole("tab", { name: "Jasa" }).click();
        const servicesGrid = page
          .getByRole("tabpanel", { name: "Jasa" })
          .locator('[data-catalogue="services"]');
        await expect(servicesGrid).toBeVisible();
        const serviceAdd = page.getByRole("button", {
          name: `Tambah ${E2E_SERVICES.oil.name} ke keranjang`,
        });
        await expect(serviceAdd).toBeVisible();
        const serviceBox = await serviceAdd.boundingBox();
        expect(serviceBox).not.toBeNull();
        expect(serviceBox!.height).toBeGreaterThanOrEqual(44);

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow).toBeLessThanOrEqual(1);
      }
    }
  });
});
