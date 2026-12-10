import { expect, test, type Page } from "@playwright/test";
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

async function expectNoPageOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test.describe("WP22 POS service desk", () => {
  test.use({ storageState: authFile("owner") });

  test("renders the ink POS shell, one catalogue search, and the paper service ticket", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pos");

    const banner = page.getByRole("banner");
    await expect(banner.getByRole("heading", { level: 1, name: "POS" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const topbarBackground = await banner.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    );
    expect(topbarBackground).not.toBe("rgb(255, 255, 255)");

    await expect(page.getByLabel("Cari katalog")).toBeVisible();
    await expect(page.getByLabel("Cari katalog")).toHaveCount(1);
    await expect(banner.getByLabel("Cari katalog")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Navigasi utama" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Buka atau tutup navigasi" })).toHaveCount(0);
    await expect(page.locator('[data-slot="page-header"]')).toHaveCount(0);
    await expect(page.getByText("Mode demo", { exact: false })).toHaveCount(0);

    const catalogue = page.getByRole("heading", { name: "Katalog", level: 2 });
    const ticket = page.locator('[data-slot="service-ticket"]');
    await expect(catalogue).toBeVisible();
    await expect(ticket).toBeVisible();
    await expect(ticket.getByRole("heading", { name: "Tiket servis" })).toBeVisible();
    await expect(ticket.getByText("DRAF", { exact: true })).toBeVisible();
    await expect(ticket.getByText(/01 Jakarta E2E/)).toBeVisible();
    for (const section of ["Pelanggan", "Kendaraan", "Pekerjaan & part", "Rincian"]) {
      await expect(ticket.getByRole("heading", { name: section })).toBeVisible();
    }

    const catalogueBox = await catalogue.boundingBox();
    const ticketBox = await ticket.boundingBox();
    expect(catalogueBox).not.toBeNull();
    expect(ticketBox).not.toBeNull();
    expect(catalogueBox!.x).toBeLessThan(ticketBox!.x);
    expect(ticketBox!.width).toBeGreaterThanOrEqual(380);
    expect(ticketBox!.width).toBeLessThanOrEqual(404);

    const aside = page.getByRole("complementary", { name: "Keranjang dan pembayaran" });
    expect(await aside.evaluate((element) => getComputedStyle(element).position)).toBe("sticky");
    await expectNoPageOverflow(page);

    const desktopHeight = (await banner.boundingBox())?.height ?? 0;
    expect(desktopHeight).toBeGreaterThanOrEqual(63.5);
    expect(desktopHeight).toBeLessThanOrEqual(64.5);

    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto("/pos");
    const tabletHeight = (await banner.boundingBox())?.height ?? 0;
    expect(tabletHeight).toBeGreaterThanOrEqual(56);
    expect(tabletHeight).toBeLessThanOrEqual(64);
    await expect(
      banner.locator("a[href='/pos'] svg.lucide-wrench").filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Keranjang/ }).first()).toBeVisible();
    await expectNoPageOverflow(page);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/pos");
    const mobileHeight = (await banner.boundingBox())?.height ?? 0;
    expect(mobileHeight).toBeGreaterThanOrEqual(56);
    expect(mobileHeight).toBeLessThanOrEqual(64);
    await expect(
      banner.locator("a[href='/pos'] svg.lucide-wrench").filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(banner.getByText("Workshop POS").first()).toBeHidden();
    const emptyCartBar = page.getByRole("button", { name: /^Keranjang/ }).first();
    await expect(emptyCartBar).toBeVisible();
    await expect(emptyCartBar).toHaveText("Keranjang · 0 item");
    await expect(emptyCartBar).not.toContainText("—");
    await expectNoPageOverflow(page);

    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto("/pos");
    await expect(banner.getByText(/\d{2} \w{3} \d{4}/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Menu POS" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Ganti outlet" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Keranjang/ })).toHaveCount(0);
    await expectNoPageOverflow(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pos");
    const trigger = page.getByRole("button", { name: "Ganti outlet" });
    await expect(trigger).toContainText("Jakarta");
    await trigger.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    const unchecked = menu.getByRole("menuitemcheckbox", { checked: false }).first();
    const targetName = await unchecked.getAttribute("aria-label");
    expect(targetName).toBeTruthy();
    await unchecked.click();
    await expect(page).toHaveURL(/\/pos$/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Ganti outlet" })).toContainText(targetName!);
  });

  test("adds service and part lines, edits ticket rows, previews totals and pays", async ({
    page,
  }) => {
    await page.goto("/pos");

    const ticket = page.locator('[data-slot="service-ticket"]');
    await expect(ticket.getByRole("heading", { name: "Rincian" })).toBeVisible();
    await expect(page.getByLabel("Diskon transaksi")).toBeVisible();
    await expect(page.getByLabel("Odometer (km)")).toBeVisible();
    await expect(page.getByLabel("Catatan")).toBeVisible();
    await expect(page.locator("details")).toHaveCount(0);

    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const changeCustomer = page.getByRole("button", { name: "Ganti pelanggan" });
    await changeCustomer.click();
    const customerSearch = page.getByLabel("Cari pelanggan");
    await expect(customerSearch).toBeVisible();
    await expect(customerSearch).toBeFocused();
    await customerSearch.fill(E2E_CUSTOMERS.jakarta.name);
    await page.getByRole("button", { name: "Cari", exact: true }).click();
    await expect(page.getByRole("region", { name: "Hasil pencarian pelanggan" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await selectCustomerAndVehicle(page, E2E_CUSTOMERS.jakarta.name);

    await expect(page.getByRole("tab", { name: "Sparepart" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Jasa" })).toBeVisible();

    await addServiceLine(page, { name: E2E_SERVICES.oil.name });
    await addPartLine(page, {
      sku: E2E_PARTS.oil.sku,
      name: E2E_PARTS.oil.name,
      quantity: "2",
      unitPrice: "90000",
      discount: "5000",
      reasonCode: "Promosi",
    });

    const cart = page.getByRole("region", { name: "Pekerjaan & part" });
    await expect(cart.getByText(E2E_SERVICES.oil.name).first()).toBeVisible();
    await expect(cart.getByText(E2E_PARTS.oil.name).first()).toBeVisible();
    await expect(cart.getByText("Suku cadang · Rp 90.000")).toBeVisible();
    await expect(cart.getByText("Rp 175.000")).toBeVisible();
    await expect(page.getByText(/Rp 360\.750/).first()).toBeVisible();

    const lineDetailTrigger = page.getByRole("button", { name: "Rincian baris 2" });
    await lineDetailTrigger.click();
    const lineDetailDialog = page
      .getByRole("dialog")
      .filter({ has: page.getByLabel("Harga satuan") });
    await expect(lineDetailDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(lineDetailDialog).toBeHidden();
    await expect(lineDetailTrigger).toBeFocused();

    await page.getByRole("button", { name: "Hapus baris 1" }).click();
    await expect(cart.getByText(E2E_SERVICES.oil.name)).toHaveCount(0);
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
    const submit = page.getByRole("button", { name: "Bayar" });
    await expect(submit).toBeDisabled();

    await page.getByLabel("Alasan override stok").fill("pendek");
    await expect(submit).toBeDisabled();

    await page.getByLabel("Alasan override stok").fill("Override stok POS E2E disetujui pelanggan");
    await expect(submit).toBeEnabled();
  });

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
    await expect(page.getByRole("navigation", { name: "Navigasi utama" })).toHaveCount(0);
    await expect(page.getByRole("banner")).toContainText("POS");
  });

  test("renders compact/2/3 catalogue rows and no overflow at 390/768/1024/1440 in light/dark", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });

      for (const width of [390, 768, 1024, 1440] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/pos");

        await expect(page.getByRole("banner").getByLabel("Cari katalog")).toHaveCount(0);
        await expect(page.getByLabel("Cari katalog")).toHaveCount(1);
        await expect(page.getByLabel("Cari katalog")).toBeVisible();

        const partsGrid = page
          .getByRole("tabpanel", { name: "Sparepart" })
          .locator('[data-catalogue="parts"]');
        await expect(partsGrid).toBeVisible();
        expect(
          await partsGrid.evaluate(
            (grid) => getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length,
          ),
        ).toBe(width < 640 ? 1 : width < 1024 ? 2 : 3);

        const firstCard = partsGrid.locator('[data-slot="pos-catalogue-card"]').first();
        expect(await firstCard.evaluate((card) => getComputedStyle(card).flexDirection)).toBe(
          width < 640 ? "row" : "column",
        );
        await expect(firstCard.locator('[data-slot="stock-meter"]')).toHaveCount(1);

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
        await expect(
          servicesGrid.locator('[data-slot="pos-catalogue-card"] [data-slot="stock-meter"]'),
        ).toHaveCount(0);
        const serviceAdd = page.getByRole("button", {
          name: `Tambah ${E2E_SERVICES.oil.name} ke keranjang`,
        });
        await expect(serviceAdd).toBeVisible();
        const serviceBox = await serviceAdd.boundingBox();
        expect(serviceBox).not.toBeNull();
        expect(serviceBox!.height).toBeGreaterThanOrEqual(44);
        expect(
          await servicesGrid.evaluate(
            (grid) => getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length,
          ),
        ).toBe(width < 640 ? 1 : width < 1024 ? 2 : 3);

        if (width < 1024) {
          await expect(page.getByRole("button", { name: /^Keranjang/ }).first()).toBeVisible();
          await expect(
            page.getByRole("complementary", { name: "Keranjang dan pembayaran" }),
          ).toHaveCount(0);
          await expect(
            page
              .getByRole("banner")
              .getByText(/\d+ item/)
              .first(),
          ).toBeHidden();
        } else {
          await expect(
            page.getByRole("complementary", { name: "Keranjang dan pembayaran" }),
          ).toBeVisible();
          await expect(page.getByRole("button", { name: /^Keranjang/ })).toHaveCount(0);
        }

        await expectNoPageOverflow(page);
      }
    }
  });
});

test.describe("WP22 POS service desk cashier", () => {
  test.use({ storageState: authFile("cashier") });

  test("is keyboard reachable at 390 and edits lines in the full-height ticket sheet", async ({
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
    await page
      .getByRole("button", { name: `Tambah ${E2E_SERVICES.tuneUp.name} ke keranjang` })
      .click();

    await partsTab.click();
    await page.getByLabel("Cari katalog").fill("TIDAK-ADA-E2E");
    await expect(page.getByText("Tidak ada hasil untuk pencarian ini.")).toBeVisible();
    await page.getByLabel("Cari katalog").fill(E2E_PARTS.oil.sku);
    await page.getByRole("button", { name: `Tambah ${E2E_PARTS.oil.name} ke keranjang` }).click();

    const cartButton = page.getByRole("button", { name: /^Keranjang/ }).first();
    await expect(cartButton).toBeVisible();
    await expect(cartButton).toContainText("2 item");
    await cartButton.click();
    const sheet = page.getByRole("dialog", { name: "Tiket servis" });
    await expect(sheet).toBeVisible();
    const sheetBox = await sheet.boundingBox();
    expect(sheetBox).not.toBeNull();
    expect(sheetBox!.height).toBeGreaterThanOrEqual(800);

    const cart = sheet.getByRole("region", { name: "Pekerjaan & part" });
    await expect(cart.getByText(E2E_PARTS.oil.name).first()).toBeVisible();
    await expect(cart.getByText(E2E_SERVICES.tuneUp.name).first()).toBeVisible();
    for (const section of ["Pelanggan", "Kendaraan", "Pekerjaan & part", "Rincian"]) {
      await expect(sheet.getByRole("heading", { name: section })).toBeVisible();
    }

    await page.getByRole("button", { name: /^Rincian baris 2$/ }).click();
    const lineDialog = page.getByRole("dialog").filter({ has: page.getByLabel("Harga satuan") });
    await expect(lineDialog.getByLabel("Harga satuan")).not.toBeEditable();
    await lineDialog.getByRole("button", { name: "Selesai" }).click();
    await expect(lineDialog).toBeHidden();

    await expect(page.getByLabel("Alasan override stok")).toHaveCount(0);
    await expect(page.getByLabel("Diskon transaksi")).toHaveCount(0);
    await expect(page.getByText("Harga dan diskon mengikuti katalog.")).toBeVisible();
    await expectNoPageOverflow(page);

    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(cartButton).toBeFocused();
  });
});
