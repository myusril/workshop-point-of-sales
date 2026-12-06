import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import { expect, test, type TestInfo } from "@playwright/test";
import { authFile } from "./support/paths";

type Row = (string | number)[];

const headers = {
  Pelanggan: ["nama*", "telepon*", "email", "alamat"],
  Kendaraan: [
    "plat_nomor*",
    "telepon_pelanggan*",
    "merek",
    "model",
    "tahun",
    "warna",
    "vin",
    "odometer",
  ],
  Sparepart: [
    "sku*",
    "nama*",
    "satuan*",
    "harga_beli*",
    "harga_jual*",
    "stok_awal",
    "stok_minimum",
  ],
} as const;

type SheetName = keyof typeof headers;

async function writeWorkbook(
  testInfo: TestInfo,
  filename: string,
  rows: Partial<Record<SheetName, Row[]>>,
): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet("Petunjuk").addRow(["Petunjuk impor data sintetis"]);
  for (const sheet of ["Pelanggan", "Kendaraan", "Sparepart"] as const) {
    const worksheet = workbook.addWorksheet(sheet);
    worksheet.addRow(headers[sheet]);
    for (const row of rows[sheet] ?? []) worksheet.addRow(row);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const file = testInfo.outputPath(filename);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(buffer));
  return file;
}

test.describe("WP2 Excel import — owner", () => {
  test.use({ storageState: authFile("owner") });

  test("owner previews, commits, sees errors, and downloads the report", async ({
    page,
  }, testInfo) => {
    await page.goto("/import");

    await expect(page.getByRole("link", { name: "Unduh templat .xlsx" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Simpan seluruh berkas" })).toBeDisabled();

    const suffix = String(Date.now()).slice(-8);
    const phone = `0812${suffix}`;
    const validFile = await writeWorkbook(testInfo, "impor-valid.xlsx", {
      Pelanggan: [[`Pelanggan Impor ${suffix}`, phone, "", ""]],
      Kendaraan: [[`B ${suffix} IMP`, phone, "Toyota", "Avanza", "2020", "Hitam", "", "1000"]],
      Sparepart: [[`IMP-${suffix}`, `Sparepart Impor ${suffix}`, "pcs", "1000", "1500", "3", "1"]],
    });

    await page.locator("#import-file").setInputFiles(validFile);
    await page.getByRole("button", { name: "Pratinjau berkas" }).click();

    const commitButton = page.getByRole("button", { name: "Simpan seluruh berkas" });
    await expect(commitButton).toBeEnabled({ timeout: 15_000 });
    await commitButton.click();

    await expect(page.getByRole("heading", { name: "Impor selesai" })).toBeVisible({
      timeout: 20_000,
    });
    const resultTable = page.getByRole("table");
    await expect(resultTable.getByText("Pelanggan", { exact: true })).toBeVisible();
    await expect(resultTable.getByText("Kendaraan", { exact: true })).toBeVisible();
    await expect(resultTable.getByText("Sparepart", { exact: true })).toBeVisible();
    await expect(page.getByText("Pelanggan dibuat")).toBeVisible();

    await page.getByRole("button", { name: "Impor berkas lain" }).click();

    const invalidFile = await writeWorkbook(testInfo, "impor-error.xlsx", {
      Pelanggan: [["", "123"]],
    });
    await page.locator("#import-file").setInputFiles(invalidFile);
    await page.getByRole("button", { name: "Pratinjau berkas" }).click();

    await expect(page.getByText("Perbaiki seluruh kesalahan sebelum menyimpan.")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("REQUIRED").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Simpan seluruh berkas" })).toBeDisabled();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Unduh laporan kesalahan" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("laporan-impor-workshop-pos.xlsx");
  });
});

test.describe("WP2 Excel import — admin", () => {
  test.use({ storageState: authFile("admin") });

  test("admin sees the Sparepart owner-only guard", async ({ page }, testInfo) => {
    await page.goto("/import");

    await expect(page.getByText("Sheet Sparepart hanya untuk Owner")).toBeVisible();

    const suffix = String(Date.now()).slice(-8);
    const file = await writeWorkbook(testInfo, "impor-admin-sparepart.xlsx", {
      Sparepart: [[`ADM-${suffix}`, `Sparepart Admin ${suffix}`, "pcs", "1000", "1500", "1", "1"]],
    });
    await page.locator("#import-file").setInputFiles(file);
    await page.getByRole("button", { name: "Pratinjau berkas" }).click();

    await expect(page.getByText("Sheet Sparepart hanya dapat diimpor oleh Owner.")).toBeVisible({
      timeout: 15_000,
    });
  });
});
