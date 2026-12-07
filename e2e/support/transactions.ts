import { expect, type Page } from "@playwright/test";
import { E2E_CUSTOMERS } from "./fixtures";
import type { E2E_OUTLETS } from "./fixtures";
import { chooseOption, optionNames } from "./ui-library";

export const E2E_BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";

export async function switchOutlet(
  page: Page,
  outlet: (typeof E2E_OUTLETS)[keyof typeof E2E_OUTLETS],
): Promise<void> {
  await page.goto("/dashboard");
  await chooseOption(page, "Ganti outlet", `${outlet.code} · ${outlet.name}`);
  await page.getByRole("button", { name: "Terapkan outlet" }).click();
  await expect(page.getByRole("banner").getByText(outlet.code, { exact: true })).toBeVisible();
}

export async function selectCustomerAndVehicle(page: Page, customerName: string): Promise<void> {
  const search = page.getByLabel("Cari pelanggan");
  const searchButton = page.getByRole("button", { name: "Cari", exact: true });
  const changeButton = page.getByRole("button", { name: "Ganti pelanggan" });
  await page.waitForLoadState("networkidle");

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await changeButton.isVisible().catch(() => false)) break;
    await search.fill(customerName);
    await searchButton.click();
    await page
      .getByRole("option", { name: new RegExp(customerName) })
      .first()
      .click();
  }
  await expect(changeButton).toBeVisible();

  const vehicle = page.getByLabel("Kendaraan", { exact: true });
  await expect(vehicle).toBeEnabled({ timeout: 15_000 });
  const vehicles = await optionNames(page, "Kendaraan", vehicle);
  expect(vehicles[0]).toBeTruthy();
  await chooseOption(page, "Kendaraan", vehicles[0]!, vehicle);
}

export async function fillLabourLine(
  page: Page,
  values: { description: string; unitPrice: string; quantity?: string; mechanic?: string },
): Promise<void> {
  await page.getByLabel("Deskripsi jasa").first().fill(values.description);
  if (values.quantity) {
    await page.getByLabel("Kuantitas").first().fill(values.quantity);
  }
  await page.getByLabel("Harga satuan").first().fill(values.unitPrice);
  if (values.mechanic) {
    await chooseOption(page, "Mekanik", values.mechanic);
  }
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
  await page.getByRole("button", { name: "Tambah suku cadang" }).click();
  await chooseOption(
    page,
    "Suku cadang",
    `${values.sku} · ${values.name}`,
    page.getByLabel("Suku cadang").last(),
  );
  await page.getByLabel("Kuantitas").last().fill(values.quantity);
  if (values.unitPrice) {
    await page.getByLabel("Harga satuan").last().fill(values.unitPrice);
  }
  if (values.discount) {
    await page.getByLabel("Diskon baris").last().fill(values.discount);
  }
  if (values.reasonCode) {
    await chooseOption(
      page,
      "Alasan override",
      values.reasonCode,
      page.getByRole("region", { name: "Baris transaksi" }).getByLabel("Alasan override").last(),
    );
  }
}

export async function submitTransaction(page: Page): Promise<{ id: string; invoice: string }> {
  const submit = page.getByRole("button", { name: "Simpan transaksi" });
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
  await page.goto("/transactions/new");
  await selectCustomerAndVehicle(page, options.customerName ?? E2E_CUSTOMERS.jakarta.name);
  await fillLabourLine(page, options);
  return submitTransaction(page);
}
