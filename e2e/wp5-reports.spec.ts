import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { chooseOption, optionNames, toggleTheme } from "./support/ui-library";
import { E2E_CUSTOMERS, E2E_MECHANICS, E2E_OUTLETS } from "./support/fixtures";
import { createLabourTransaction, switchOutlet } from "./support/transactions";
import {
  currentActorOutletId,
  currentJakartaMonthRange,
  expectXlsxExport,
} from "./support/reports";

test.describe.configure({ timeout: 180_000 });

function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

test.describe("WP5 reports and exports", () => {
  test.describe("owner", () => {
    test.use({ storageState: authFile("owner") });

    test("all reports, consolidated scope, void toggle, and exports", async ({ page }) => {
      const suffix = uniqueSuffix();
      const { invoice } = await createLabourTransaction(page, {
        description: `Servis laporan ${suffix}`,
        unitPrice: "150000",
        mechanic: E2E_MECHANICS.jakarta,
      });

      await page.getByRole("button", { name: "Tambah pembayaran" }).click();
      let dialog = page.getByRole("dialog");
      await chooseOption(
        page,
        "Metode pembayaran",
        "Tunai",
        dialog.getByLabel("Metode pembayaran"),
      );
      await dialog.getByLabel("Nominal diterima").fill("200000");
      await dialog.getByRole("button", { name: "Simpan pembayaran" }).click();
      await expect(page.getByText("Lunas").first()).toBeVisible();

      const reason = `Salah input laporan ${suffix}`;
      await page.getByRole("button", { name: "Batalkan transaksi" }).click();
      dialog = page.getByRole("dialog");
      await dialog.getByLabel("Alasan pembatalan").fill(reason);
      await chooseOption(
        page,
        "Metode pengembalian",
        "Transfer",
        dialog.getByLabel("Metode pengembalian"),
      );
      await dialog.getByLabel("Referensi pengembalian").fill(`REF-${suffix}`);
      await dialog.getByRole("button", { name: "Batalkan transaksi" }).click();
      await expect(page.getByText("Transaksi berhasil dibatalkan.")).toBeVisible();

      const { from, to } = currentJakartaMonthRange();

      await page.goto("/reports");
      await expect(page.getByRole("heading", { level: 1, name: "Laporan" })).toBeVisible();
      for (const label of [
        "Penjualan Harian",
        "Pendapatan",
        "Beban Mekanik",
        "Stok",
        "Aging Utang",
        "Log Void",
      ]) {
        await expect(
          page
            .getByRole("navigation", { name: "Navigasi utama" })
            .getByRole("link", { name: label }),
        ).toBeVisible();
      }

      await page.goto(`/reports/daily-sales?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Penjualan Harian" })).toBeVisible();
      await expect(page.getByLabel("Outlet laporan")).toBeVisible();
      expect(await optionNames(page, "Outlet laporan")).toContain("Konsolidasi");
      const dailyExport = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      expect(dailyExport).toContain("/api/v1/reports/daily-sales/export.xlsx");
      await expectXlsxExport(page, dailyExport!);

      await page.getByLabel("Sertakan void").check();
      await page.getByRole("button", { name: "Terapkan", exact: true }).click();
      await expect(page).toHaveURL(/includeVoid=true/);
      await expect(page.getByRole("heading", { name: "Bagian void" })).toBeVisible();

      await chooseOption(page, "Outlet laporan", "Konsolidasi");
      await page.getByRole("button", { name: "Terapkan", exact: true }).click();
      await expect(page).toHaveURL(/outletId=all/);
      await expect(page.getByRole("row", { name: /01 Jakarta E2E/ }).first()).toBeVisible();
      await expect(page.getByRole("row", { name: /02 Bandung E2E/ }).first()).toBeVisible();

      await page.goto(`/reports/revenue?outletId=all&from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Pendapatan" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Metode pembayaran" })).toBeVisible();
      await expect(page.getByText("Tunai").first()).toBeVisible();
      const revenueExport = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      await expectXlsxExport(page, revenueExport!);

      await page.goto(`/reports/mechanic-workload?outletId=all&from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Beban Mekanik" })).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Mekanik" })).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Nilai" })).toBeVisible();
      const workloadExport = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      await expectXlsxExport(page, workloadExport!);

      await page.goto(`/reports/stock?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Stok" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Stok saat ini" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Pergerakan" })).toBeVisible();
      await expect(page.getByLabel("Hanya stok rendah")).toBeVisible();
      const stockExport = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      await expectXlsxExport(page, stockExport!);
      await page.getByRole("link", { name: "Pergerakan" }).click();
      await expect(page).toHaveURL(/view=movements/);

      await page.goto(`/reports/void-log?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Log Void" })).toBeVisible();
      await expect(page.getByRole("row", { name: new RegExp(invoice) })).toBeVisible();
      await expect(page.getByText(reason)).toBeVisible();
      const voidExport = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      await expectXlsxExport(page, voidExport!);

      await page.goto("/purchasing/aging");
      await expect(
        page.getByRole("heading", { level: 1, name: "Aging Utang Usaha" }),
      ).toBeVisible();
      const agingExport = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      await expectXlsxExport(page, agingExport!);

      await page.goto("/purchasing/aging?outletId=all");
      await expect(
        page.getByRole("region", { name: "Ringkasan aging utang per outlet" }),
      ).toBeVisible();
      await expect(page.getByRole("row", { name: /01 Jakarta E2E/ }).first()).toBeVisible();
      await expect(page.getByRole("row", { name: /02 Bandung E2E/ }).first()).toBeVisible();
    });

    test("responsive, empty, invalid filter, loading, and export limits", async ({ page }) => {
      const { from, to } = currentJakartaMonthRange();

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/reports/daily-sales?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Penjualan Harian" })).toBeVisible();
      await toggleTheme(page);
      await expect(page.locator("html")).toHaveClass(/dark/);
      const wideOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(wideOverflow).toBe(false);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/reports/stock?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Stok" })).toBeVisible();
      const narrowOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(narrowOverflow).toBe(false);

      await page.goto("/reports/void-log?from=2099-01-01&to=2099-01-31");
      await expect(page.getByText("Belum ada void pada periode ini").first()).toBeVisible();

      await page.goto("/reports/daily-sales?from=2026-12-10&to=2026-12-01");
      await expect(page.getByText(/Filter tidak valid/).first()).toBeVisible();

      const outletId = await currentActorOutletId(page);
      const tooLarge = await page.request.get(
        `/api/v1/reports/daily-sales/export.xlsx?outletId=${outletId}&from=2025-01-01&to=2026-01-02`,
      );
      expect(tooLarge.status()).toBe(422);
      const tooLargeBody = (await tooLarge.json()) as { error: { code: string } };
      expect(tooLargeBody.error.code).toBe("REPORT_RANGE_TOO_LARGE");
    });
  });

  test.describe("cashier", () => {
    test.use({ storageState: authFile("cashier") });

    test("only daily sales is visible and direct report access is denied", async ({ page }) => {
      const { from, to } = currentJakartaMonthRange();
      await page.goto("/reports");
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Penjualan Harian",
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Pendapatan",
        }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Log Void",
        }),
      ).toHaveCount(0);

      await page.goto(`/reports/daily-sales?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Penjualan Harian" })).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Outlet laporan" })).toHaveCount(0);
      const exportHref = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      await expectXlsxExport(page, exportHref!);

      await page.goto(`/reports/daily-sales?from=${from}&to=${to}&outletId=all`);
      await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();

      await page.goto(`/reports/revenue?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();

      const outletId = await currentActorOutletId(page);
      const denied = await page.request.get(
        `/api/v1/reports/revenue/export.xlsx?outletId=${outletId}&from=${from}&to=${to}`,
      );
      expect(denied.status()).toBe(403);
      const deniedBody = (await denied.json()) as { error: { code: string } };
      expect(deniedBody.error.code).toBe("REPORT_FORBIDDEN");

      const consolidated = await page.request.get(
        `/api/v1/reports/daily-sales/export.xlsx?outletId=all&from=${from}&to=${to}`,
      );
      expect(consolidated.status()).toBe(403);
      const consolidatedBody = (await consolidated.json()) as { error: { code: string } };
      expect(consolidatedBody.error.code).toBe("REPORT_CONSOLIDATED_FORBIDDEN");
    });
  });

  test.describe("admin", () => {
    test.use({ storageState: authFile("admin") });

    test("admin sees outlet reports without a consolidated selector", async ({ page }) => {
      const { from, to } = currentJakartaMonthRange();
      await page.goto("/reports");
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Pendapatan",
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Log Void",
        }),
      ).toBeVisible();

      await page.goto(`/reports/daily-sales?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Penjualan Harian" })).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Outlet laporan" })).toHaveCount(0);

      await page.goto(`/reports/daily-sales?from=${from}&to=${to}&outletId=all`);
      await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();

      const outletId = await currentActorOutletId(page);
      const ownExport = await page.request.get(
        `/api/v1/reports/daily-sales/export.xlsx?outletId=${outletId}&from=${from}&to=${to}`,
      );
      expect(ownExport.status()).toBe(200);

      const consolidated = await page.request.get(
        `/api/v1/reports/daily-sales/export.xlsx?outletId=all&from=${from}&to=${to}`,
      );
      expect(consolidated.status()).toBe(403);
      const body = (await consolidated.json()) as { error: { code: string } };
      expect(body.error.code).toBe("REPORT_CONSOLIDATED_FORBIDDEN");
    });
  });

  test.describe("mechanic", () => {
    test.use({ storageState: authFile("mechanic") });

    test("self workload only, without value or customer data", async ({ page, browser }) => {
      const suffix = uniqueSuffix();
      const description = `Servis mekanik ${suffix}`;
      const ownerContext = await browser.newContext({ storageState: authFile("owner") });
      const ownerPage = await ownerContext.newPage();
      let invoice = "";
      try {
        await switchOutlet(ownerPage, E2E_OUTLETS.bandung);
        const created = await createLabourTransaction(ownerPage, {
          customerName: E2E_CUSTOMERS.bandung.name,
          description,
          unitPrice: "90000",
          mechanic: E2E_MECHANICS.bandung,
        });
        invoice = created.invoice;
      } finally {
        await ownerContext.close();
      }
      expect(invoice).not.toBe("");

      const { from, to } = currentJakartaMonthRange();
      await page.goto("/reports");
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Beban Kerja Saya",
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Navigasi utama" }).getByRole("link", {
          name: "Penjualan Harian",
        }),
      ).toHaveCount(0);

      await page.goto(`/reports/mechanic-workload?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { level: 1, name: "Beban Kerja Saya" })).toBeVisible();
      await expect(page.getByText(invoice).first()).toBeVisible();
      await expect(page.getByText(description).first()).toBeVisible();
      await expect(page.getByRole("columnheader", { name: "Nilai" })).toHaveCount(0);
      await expect(page.getByText(E2E_CUSTOMERS.bandung.name)).toHaveCount(0);
      await expect(page.getByText(E2E_CUSTOMERS.bandung.phone)).toHaveCount(0);
      await expect(page.getByRole("combobox", { name: "Outlet laporan" })).toHaveCount(0);

      const exportHref = await page
        .getByRole("link", { name: "Ekspor Excel" })
        .getAttribute("href");
      await expectXlsxExport(page, exportHref!);

      await page.goto(`/reports/daily-sales?from=${from}&to=${to}`);
      await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();
    });
  });
});
