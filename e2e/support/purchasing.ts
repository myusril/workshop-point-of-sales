import { expect, type Page } from "@playwright/test";
import { chooseOption } from "./ui-library";

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function isoDaysFromToday(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function createSupplier(
  page: Page,
  values: { name: string; contactName?: string; phone?: string; email?: string },
): Promise<{ id: string; name: string }> {
  await page.goto("/purchasing/suppliers/new");
  await page.getByLabel("Nama supplier").fill(values.name);
  if (values.contactName) await page.getByLabel("Nama kontak").fill(values.contactName);
  if (values.phone) await page.getByLabel("Telepon").fill(values.phone);
  if (values.email) await page.getByLabel("Email").fill(values.email);
  await page.getByRole("button", { name: "Simpan supplier" }).click();
  await page.waitForURL(/\/purchasing\/suppliers\/[0-9a-f-]+\?notice=created/, {
    timeout: 20_000,
  });
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  await expect(page.getByRole("heading", { level: 1, name: values.name })).toBeVisible();
  return { id, name: values.name };
}

export async function createPurchaseOrder(
  page: Page,
  values: {
    supplierName: string;
    lines: { sku: string; name: string; quantity: string; unitCost: string }[];
    notes?: string;
  },
): Promise<{ id: string; poNumber: string }> {
  await page.goto("/purchasing/purchase-orders/new");
  await chooseOption(page, "Supplier aktif", values.supplierName);
  if (values.notes) await page.getByLabel("Catatan PO").fill(values.notes);

  for (let index = 0; index < values.lines.length; index += 1) {
    const line = values.lines[index];
    if (!line) continue;
    if (index > 0) await page.getByRole("button", { name: "Tambah baris" }).click();
    await chooseOption(
      page,
      "Suku cadang",
      `${line.sku} · ${line.name}`,
      page.getByLabel("Suku cadang").nth(index),
    );
    await page.getByLabel("Kuantitas").nth(index).fill(line.quantity);
    await page.getByLabel("Harga pokok satuan").nth(index).fill(line.unitCost);
  }

  await page.getByRole("button", { name: "Simpan purchase order" }).click();
  await page.waitForURL(/\/purchasing\/purchase-orders\/[0-9a-f-]+\?notice=created/, {
    timeout: 20_000,
  });
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  const poNumber = await page.getByRole("heading", { level: 1 }).innerText();
  return { id, poNumber };
}

export async function receiveGoods(
  page: Page,
  quantitiesBySku: Record<string, string>,
): Promise<void> {
  await page.getByRole("button", { name: "Terima barang" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (const [sku, quantity] of Object.entries(quantitiesBySku)) {
    await dialog.getByLabel(new RegExp(`Kuantitas diterima ${sku}`)).fill(quantity);
  }
  await dialog.getByRole("button", { name: "Simpan penerimaan" }).click();
  await expect(dialog).toBeHidden({ timeout: 20_000 });
  await expect(page.getByText("Penerimaan barang berhasil dicatat.")).toBeVisible();
  await expect(page.getByRole("row", { name: /GR\// }).first()).toBeVisible();
}

export async function createPayable(
  page: Page,
  values: {
    invoiceNumber: string;
    issuedAt: string;
    dueDate: string;
    total: string;
    notes?: string;
  },
): Promise<{ id: string; invoiceNumber: string }> {
  await page.getByRole("button", { name: "Catat utang supplier" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Nomor invoice supplier").fill(values.invoiceNumber);
  await dialog.getByLabel("Tanggal invoice").fill(values.issuedAt);
  await dialog.getByLabel("Jatuh tempo").fill(values.dueDate);
  await dialog.getByLabel("Total utang").fill(values.total);
  if (values.notes) await dialog.getByLabel("Catatan").fill(values.notes);
  await dialog.getByRole("button", { name: "Simpan utang" }).click();
  await page.waitForURL(/\/purchasing\/payables\/[0-9a-f-]+\?notice=created/, {
    timeout: 20_000,
  });
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  return { id, invoiceNumber: values.invoiceNumber };
}

export async function recordPayment(
  page: Page,
  values: { amount: string; method?: string; reference?: string },
): Promise<void> {
  await page.getByRole("button", { name: "Catat pembayaran" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Nominal pembayaran").fill(values.amount);
  if (values.method) {
    const methodLabels: Record<string, string> = {
      cash: "Tunai",
      transfer: "Transfer",
      qris: "QRIS",
      debit: "Debit",
      credit: "Kredit",
    };
    await chooseOption(
      page,
      "Metode pembayaran",
      methodLabels[values.method] ?? values.method,
      dialog.getByLabel("Metode pembayaran"),
    );
  }
  if (values.reference) await dialog.getByLabel("Referensi pembayaran").fill(values.reference);
  await dialog.getByRole("button", { name: "Simpan pembayaran" }).click();
}
