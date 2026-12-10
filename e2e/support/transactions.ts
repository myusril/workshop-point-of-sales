import { expect, type Locator, type Page } from "@playwright/test";
import { E2E_CUSTOMERS } from "./fixtures";
import type { E2E_OUTLETS } from "./fixtures";
import { chooseOption, optionNames } from "./ui-library";

export const E2E_BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";

export async function switchOutlet(
  page: Page,
  outlet: (typeof E2E_OUTLETS)[keyof typeof E2E_OUTLETS],
): Promise<void> {
  await page.goto("/dashboard");
  const trigger = page.getByRole("button", { name: "Ganti outlet" });
  if (!(await trigger.isVisible())) {
    await page.getByRole("button", { name: "Buka atau tutup navigasi" }).click();
  }
  await trigger.click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitemcheckbox", { name: outlet.name }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Ganti outlet" })).toContainText(outlet.name);
}

async function ensureOrderPanel(page: Page): Promise<void> {
  const cartButton = page.getByRole("button", { name: /^Keranjang/ }).first();
  if (await cartButton.isVisible().catch(() => false)) {
    const sheet = page.getByRole("dialog", { name: "Tiket servis" });
    if (!(await sheet.isVisible().catch(() => false))) {
      await cartButton.click();
      await expect(sheet).toBeVisible();
    }
    return;
  }
  await expect(page.getByRole("region", { name: "Pekerjaan & part" })).toBeVisible();
}

async function closeCartSheet(page: Page): Promise<void> {
  const sheet = page.getByRole("dialog", { name: "Tiket servis" });
  if (await sheet.isVisible().catch(() => false)) {
    await sheet.getByRole("button", { name: "Tutup" }).click();
    await expect(sheet).toBeHidden();
  }
}

export async function selectCustomerAndVehicle(page: Page, customerName: string): Promise<void> {
  await page.waitForLoadState("networkidle");
  await ensureOrderPanel(page);

  const search = page.getByLabel("Cari pelanggan");
  await expect(search).toBeVisible();
  const searchButton = page.getByRole("button", { name: "Cari", exact: true });
  const changeCustomer = page.getByRole("button", { name: "Ganti pelanggan" });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await changeCustomer.isVisible().catch(() => false)) break;
    await search.fill(customerName);
    await searchButton.click();
    await page
      .getByRole("region", { name: "Hasil pencarian pelanggan" })
      .getByRole("button", { name: new RegExp(customerName) })
      .first()
      .click();
  }
  await expect(changeCustomer).toBeVisible();

  const vehicle = page.getByLabel("Kendaraan", { exact: true });
  await expect(vehicle).toBeEnabled({ timeout: 15_000 });
  const vehicles = await optionNames(page, "Kendaraan", vehicle);
  expect(vehicles[0]).toBeTruthy();
  await chooseOption(page, "Kendaraan", vehicles[0]!, vehicle);
  await expect(page.getByRole("dialog", { name: "Pelanggan dan kendaraan" })).toHaveCount(0);
  await closeCartSheet(page);
}

async function openLineDetails(page: Page): Promise<Locator> {
  await ensureOrderPanel(page);
  const detailsButtons = page.getByRole("button", { name: /^Rincian baris \d+$/ });
  await detailsButtons.last().click();
  const dialog = page.getByRole("dialog").filter({ has: page.getByLabel("Harga satuan") });
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function fillLabourLine(
  page: Page,
  values: { description: string; unitPrice: string; quantity?: string; mechanic?: string },
): Promise<void> {
  const lineCount = await page.locator("[data-order-line]").count();
  if (lineCount === 0) {
    await ensureOrderPanel(page);
    await page.getByRole("button", { name: "Tambah jasa manual" }).first().click();
  }

  const dialog = await openLineDetails(page);
  await dialog.getByLabel("Deskripsi jasa").fill(values.description);
  if (values.quantity) {
    await dialog.getByLabel("Kuantitas").fill(values.quantity);
  }
  await dialog.getByLabel("Harga satuan").fill(values.unitPrice);
  if (values.mechanic) {
    await chooseOption(page, "Mekanik", values.mechanic, dialog.getByLabel("Mekanik"));
  }
  await dialog.getByRole("button", { name: "Selesai" }).click();
  await expect(dialog).toBeHidden();
}

export async function addPartLine(
  page: Page,
  values: {
    sku: string;
    name: string;
    quantity: string;
    unitPrice?: string;
    discount?: string;
    reasonCode?: string;
  },
): Promise<void> {
  await page.getByRole("tab", { name: "Sparepart" }).click();
  await page.getByLabel("Cari katalog").fill(values.sku);
  const addButton = page.getByRole("button", {
    name: `Tambah ${values.name} ke keranjang`,
  });
  await expect(addButton).toBeVisible();
  await addButton.click();

  const dialog = await openLineDetails(page);
  await dialog.getByLabel("Kuantitas").fill(values.quantity);
  if (values.unitPrice) {
    await dialog.getByLabel("Harga satuan").fill(values.unitPrice);
  }
  if (values.discount) {
    await dialog.getByLabel("Diskon baris").fill(values.discount);
  }
  if (values.reasonCode) {
    await chooseOption(
      page,
      "Alasan override",
      values.reasonCode,
      dialog.getByLabel("Alasan override"),
    );
  }
  await dialog.getByRole("button", { name: "Selesai" }).click();
  await expect(dialog).toBeHidden();
  await closeCartSheet(page);
}

export async function addServiceLine(
  page: Page,
  values: {
    name: string;
    quantity?: string;
    unitPrice?: string;
    discount?: string;
    reasonCode?: string;
  },
): Promise<void> {
  await page.getByRole("tab", { name: "Jasa" }).click();
  const search = page.getByLabel("Cari katalog");
  await search.fill(values.name);
  const addButton = page.getByRole("button", {
    name: `Tambah ${values.name} ke keranjang`,
  });
  await expect(addButton).toBeVisible();
  await addButton.click();

  const dialog = await openLineDetails(page);
  if (values.quantity) {
    await dialog.getByLabel("Kuantitas").fill(values.quantity);
  }
  if (values.unitPrice) {
    await dialog.getByLabel("Harga satuan").fill(values.unitPrice);
  }
  if (values.discount) {
    await dialog.getByLabel("Diskon baris").fill(values.discount);
  }
  if (values.reasonCode) {
    await chooseOption(
      page,
      "Alasan override",
      values.reasonCode,
      dialog.getByLabel("Alasan override"),
    );
  }
  await dialog.getByRole("button", { name: "Selesai" }).click();
  await expect(dialog).toBeHidden();
  await closeCartSheet(page);
}

export async function submitTransaction(page: Page): Promise<{ id: string; invoice: string }> {
  await ensureOrderPanel(page);
  const submit = page.getByRole("button", { name: "Bayar" });
  await expect(submit).toBeEnabled();
  await submit.click();
  await page.waitForURL(/\/transactions\/[0-9a-f-]+\?notice=created/, { timeout: 20_000 });
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  const invoice = await page.getByRole("heading", { level: 1 }).innerText();
  return { id, invoice };
}

export async function createLabourTransaction(
  page: Page,
  options: {
    customerName?: string;
    description: string;
    unitPrice: string;
    mechanic?: string;
    quantity?: string;
  },
): Promise<{ id: string; invoice: string }> {
  await page.goto("/pos");
  await selectCustomerAndVehicle(page, options.customerName ?? E2E_CUSTOMERS.jakarta.name);
  await fillLabourLine(page, options);
  return submitTransaction(page);
}
