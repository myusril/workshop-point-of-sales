import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";
import { Client } from "pg";

import { databaseUrl, SEED_OUTLET_ID, uniqueSuffix } from "./env";
import {
  createOutletViaApi,
  createStaffViaApi,
  expectNoHorizontalOverflow,
  newStaffInput,
  signInWithApi,
  signInWithPassword,
} from "./helpers";

async function countCrossOutletDenials(): Promise<number> {
  const client = new Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 3_000 });
  try {
    await client.connect();
    const result = await client.query(
      `select count(*)::int as count from audit_log where action = 'rbac.cross_outlet_denied'`,
    );
    return result.rows[0]?.count ?? 0;
  } finally {
    await client.end().catch(() => undefined);
  }
}

test.describe("reports, export, audit, and settings", () => {
  test.beforeEach(async ({ context }) => {
    await signInWithApi(context, "owner");
    // Earlier suites create outlets sorting before "Outlet Pusat"; pin this
    // suite to the documented seed outlet instead of relying on bootstrap order.
    // A single-outlet account cannot "switch", so only call the endpoint when
    // the session is on another outlet.
    const session = await context.request.get("/api/v1/auth/session");
    expect(session.status()).toBe(200);
    const payload = (await session.json()) as {
      session: { activeOutletId: string | null };
    };
    if (payload.session.activeOutletId !== SEED_OUTLET_ID) {
      const response = await context.request.post("/api/v1/auth/session/outlet", {
        data: { outletId: SEED_OUTLET_ID },
      });
      expect(response.status(), await response.text()).toBe(200);
    }
  });

  test("shows every report tab and downloads the active outlet CSV", async ({ page }) => {
    await page.goto("/reports");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toContainText("Laporan");
    await expect(heading).toContainText("Outlet Pusat");
    await expect(
      page.getByRole("main").getByText("Outlet aktif", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Semua outlet")).toHaveCount(0);
    await expect(
      page.getByRole("form", { name: "Filter laporan" }).getByRole("combobox"),
    ).toHaveCount(0);

    for (const label of [
      "Penjualan harian",
      "Komposisi pembayaran",
      "Jasa vs produk",
      "Produktivitas teknisi",
      "Valuasi stok",
      "Akhir hari",
    ]) {
      await expect(page.getByRole("link", { name: label, exact: true })).toBeVisible();
    }

    await page.getByRole("link", { name: "Komposisi pembayaran", exact: true }).click();
    await expect(page.getByRole("table", { name: /Pembayaran diterima/ })).toBeVisible();
    await expect(page.getByText("Kas diharapkan").first()).toBeVisible();

    const exportButton = page.getByRole("button", {
      name: "Unduh CSV Komposisi pembayaran untuk Outlet Pusat",
    });
    await page.route("**/api/v1/export/reports/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
    const downloadPromise = page.waitForEvent("download");
    await exportButton.click();
    await expect(exportButton).toBeDisabled();
    await expect(exportButton).toHaveAttribute("aria-busy", "true");
    await expect(
      page.getByText("Menyiapkan CSV Komposisi pembayaran untuk Outlet Pusat…"),
    ).toBeVisible();
    const [download] = await Promise.all([downloadPromise]);
    await page.unroute("**/api/v1/export/reports/**");
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    expect(download.suggestedFilename()).toMatch(
      /^laporan-komposisi-pembayaran-outlet-pusat-[0-9a-f]{8}-\d{4}-\d{2}-\d{2}(_\d{4}-\d{2}-\d{2})?\.csv$/,
    );
    await expect(
      page.getByText(
        `CSV Komposisi pembayaran untuk Outlet Pusat diunduh: ${download.suggestedFilename()}`,
      ),
    ).toBeVisible();
    const content = await readFile(filePath!, "utf8");
    expect(content.charCodeAt(0)).toBe(0xfeff);
    expect(content).toContain(
      "Outlet,Dari,Sampai,Metode,Pembayaran,Pengembalian,Neto,Kembalian",
    );
    expect(content).toContain("Outlet Pusat");
    expect(content).not.toContain("Outlet Cabang");
    expect(content).toContain("Kas diharapkan");
  });

  test("renders an explicit empty end-of-day state without invented rows", async ({ page }) => {
    await page.goto("/reports?report=end-of-day&from=2019-01-02&to=2019-01-02");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toContainText("Laporan");
    await expect(heading).toContainText("Outlet Pusat");
    await expect(page.getByText(/Akhir hari \d{2} \w+ \d{4}/)).toBeVisible();
    await expect(page.getByText("Tidak ada transaksi pada 2019-01-02.")).toBeVisible();
    await expect(page.getByRole("table", { name: "Jumlah transaksi menurut status" })).toBeVisible();
    await expect(page.getByText(/Tidak ada transaksi pada|Transaksi batal akan muncul/).first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: /Outlet Pusat/ }),
    ).toHaveCount(4);
  });

  test("shows an honest error state for an impossible range without numbers", async ({ page }) => {
    await page.goto("/reports?from=2020-01-01&to=2026-01-01");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Outlet Pusat");
    await expect(page.getByText("Laporan gagal dimuat.", { exact: true })).toBeVisible();
    await expect(page.getByText(/Rentang laporan maksimal 366 hari/)).toBeVisible();
    await expect(page.getByText(/Angka tidak ditampilkan agar tidak menyesatkan/)).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Coba lagi" })).toBeVisible();
    await expect(page.getByRole("region", { name: /Outlet Pusat/ })).toHaveCount(1);
    await expect(
      page.getByRole("form", { name: "Filter laporan" }).getByRole("button", { name: /Unduh CSV/ }),
    ).toHaveCount(0);
  });

  test("keeps a past stock-valuation date canonical for report navigation", async ({ page }) => {
    await page.goto("/reports?report=stock-valuation&to=2020-01-01");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Outlet Pusat");
    await expect(page.getByLabel("Tanggal valuasi")).toHaveValue("2020-01-01");

    await page.getByRole("link", { name: "Penjualan harian", exact: true }).click();
    await expect(page.getByText("Laporan gagal dimuat.")).toHaveCount(0);
    await expect(page.getByLabel("Dari tanggal")).toHaveValue("2020-01-01");
    await expect(page.getByLabel("Sampai tanggal")).toHaveValue("2020-01-01");
    await expect(page.getByRole("table", { name: "Penjualan harian" })).toBeVisible();
  });

  test("announces an export failure and keeps the action retryable", async ({ page }) => {
    await page.route("**/api/v1/export/reports/**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL", message: "Ekspor gagal." } }),
      }),
    );
    await page.goto("/reports");
    const exportButton = page.getByRole("button", {
      name: "Unduh CSV Penjualan harian untuk Outlet Pusat",
    });
    await exportButton.click();
    await expect(
      page.getByRole("form", { name: "Filter laporan" }).getByRole("alert"),
    ).toContainText(
      "CSV Penjualan harian untuk Outlet Pusat tidak dapat dibuat. Coba lagi.",
    );
    await expect(exportButton).toBeEnabled();
    await expect(exportButton).not.toHaveAttribute("aria-busy", "true");
    await expect(
      page.getByRole("form", { name: "Filter laporan" }).getByRole("status"),
    ).not.toContainText("Menyiapkan CSV");
  });

  test("keeps the outlet title and export action usable at 320 and 1440", async ({ page }) => {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/reports");
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Outlet Pusat");
      await expect(
        page.getByRole("button", { name: "Unduh CSV Penjualan harian untuk Outlet Pusat" }),
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });

  test("shows every date value and picker affordance without clipping", async ({ page }) => {
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of [
        "/reports",
        "/reports?report=end-of-day",
        "/reports?report=stock-valuation",
      ]) {
        await page.goto(route);
        const clipped = await page.locator('input[type="date"]').evaluateAll((inputs) =>
          inputs
            .filter((input) => input.scrollWidth > input.clientWidth + 1)
            .map((input) => ({
              id: input.id,
              clientWidth: input.clientWidth,
              scrollWidth: input.scrollWidth,
            })),
        );
        expect(clipped, `${route} at ${width}`).toEqual([]);
      }
    }
  });

  test("a long unbroken outlet name never overflows at 320", async ({ context, page }) => {
    const longName = `Zona${"X".repeat(56)}`;
    const outlet = await createOutletViaApi(context, { name: longName });
    const switched = await context.request.post("/api/v1/auth/session/outlet", {
      data: { outletId: outlet.id },
    });
    expect(switched.status(), await switched.text()).toBe(200);

    await page.setViewportSize({ width: 320, height: 900 });
    await page.goto("/reports");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(longName);
    await expectNoHorizontalOverflow(page);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: `Unduh CSV Penjualan harian untuk ${longName}` }).click(),
    ]);
    expect(download.suggestedFilename()).toContain("-zona");
    await expect(page.getByText(/diunduh: laporan-/)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expectNoHorizontalOverflow(page);
  });

  test("saves settings and surfaces the change in the audit log", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.getByRole("heading", { level: 1, name: "Pengaturan" })).toBeVisible();

    const tax = page.getByLabel("Tarif pajak (%)");
    await tax.fill("");
    await page.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(page.getByText("Periksa isian angka.")).toBeVisible();
    await expect(
      page.getByText("Tarif pajak harus bilangan bulat 0 sampai 100.").first(),
    ).toBeVisible();

    await tax.fill("12");
    await page.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(
      page.getByText("Pengaturan disimpan dan dicatat di log audit."),
    ).toBeVisible();

    await page.goto("/audit");
    await expect(page.getByRole("heading", { level: 1, name: "Log audit" })).toBeVisible();
    await page.getByLabel("Jenis aksi").selectOption("settings.updated");
    await page.getByRole("button", { name: "Terapkan filter" }).click();
    await expect(page.getByRole("table", { name: "Log audit" })).toBeVisible();
    const auditTable = page.getByRole("table", { name: "Log audit" });
    await expect(auditTable.getByText("Pengaturan outlet diubah").first()).toBeVisible();
    await expect(auditTable.getByText("Rina Wijaya").first()).toBeVisible();
    await auditTable.getByText("Lihat perubahan").first().click();
    await expect(auditTable.getByText("taxRate").first()).toBeVisible();

    // Restore the shared seed outlet so later specs keep their fixture.
    await page.goto("/settings");
    await page.getByLabel("Tarif pajak (%)").fill("11");
    await page.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(
      page.getByText("Pengaturan disimpan dan dicatat di log audit."),
    ).toBeVisible();
  });

  test("denies the Cashier audit, settings, and CSV export", async ({ context, page }) => {
    await context.clearCookies();
    await signInWithApi(context, "cashier");

    await page.goto("/reports");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Outlet Pusat");
    await expect(page.getByRole("button", { name: /Unduh CSV/ })).toHaveCount(0);

    const exportResponse = await page.request.get(
      "/api/v1/export/reports/daily-sales?from=2026-11-27&to=2026-11-27",
    );
    expect(exportResponse.status()).toBe(403);

    const auditResponse = await page.request.get("/api/v1/audit");
    expect(auditResponse.status()).toBe(403);

    const settingsResponse = await page.request.get(
      "/api/v1/settings?outletId=b0000000-0000-4000-8000-000000000002",
    );
    expect(settingsResponse.status()).toBe(403);

    const auditPage = await page.goto("/audit");
    expect(auditPage?.status()).toBe(403);
    await expect(page.getByRole("heading", { level: 1, name: "Akses ditolak" })).toBeVisible();
    await expect(page.getByTestId("permission-denied")).toContainText(
      "Hanya Pemilik yang dapat membaca log audit.",
    );

    const settingsPage = await page.goto("/settings");
    expect(settingsPage?.status()).toBe(403);
    await expect(page.getByRole("heading", { level: 1, name: "Akses ditolak" })).toBeVisible();
    await expect(page.getByTestId("permission-denied")).toContainText(
      "Hanya Pemilik yang dapat mengubah pengaturan.",
    );
  });

  test("denies the Admin audit and settings but allows export", async ({ context, page }) => {
    await context.clearCookies();
    await signInWithApi(context, "admin");
    const pinned = await context.request.post("/api/v1/auth/session/outlet", {
      data: { outletId: SEED_OUTLET_ID },
    });
    expect(pinned.status(), await pinned.text()).toBe(200);

    const auditResponse = await page.request.get("/api/v1/audit");
    expect(auditResponse.status()).toBe(403);
    const settingsResponse = await page.request.get(
      "/api/v1/settings?outletId=b0000000-0000-4000-8000-000000000002",
    );
    expect(settingsResponse.status()).toBe(403);

    await page.goto("/reports");
    await expect(
      page.getByRole("button", { name: "Unduh CSV Penjualan harian untuk Outlet Pusat" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Log audit", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Pengaturan", exact: true })).toHaveCount(0);
  });

  test("denies a cross-outlet export at the HTTP route and keeps the active outlet", async ({
    context,
    page,
  }) => {
    const outlet = await createOutletViaApi(context, {
      name: `Zona Ekspor ${uniqueSuffix()}`,
    });
    const before = await countCrossOutletDenials();

    for (const href of [
      `/api/v1/export/reports/daily-sales?from=2026-11-27&to=2026-11-27&outletId=${outlet.id}`,
      `/api/v1/export/ledger?from=2026-11-27&to=2026-11-27&outletId=${outlet.id}`,
    ]) {
      const response = await page.request.get(href);
      expect(response.status()).toBe(403);
      const body = (await response.json()) as { error?: { message?: string } };
      expect(body.error?.message ?? "").not.toContain(outlet.name);
    }
    expect(await countCrossOutletDenials()).toBe(before + 2);

    await page.goto(`/reports?outletId=${outlet.id}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Outlet Pusat");
    await expect(page.getByRole("heading", { level: 1 })).not.toContainText(outlet.name);
    await expect(page.getByText("Semua outlet")).toHaveCount(0);
  });

  test("denies the Mechanic the report page", async ({ browser, context }) => {
    const baseURL = test.info().project.use.baseURL;
    if (!baseURL) throw new Error("Playwright baseURL is not configured");

    await signInWithApi(context, "owner");
    const staff = newStaffInput("MECHANIC");
    await createStaffViaApi(context, staff);

    const mechanicContext = await browser.newContext({ baseURL });
    const mechanicPage = await mechanicContext.newPage();
    try {
      await signInWithPassword(mechanicContext, staff.username, staff.password);
      const response = await mechanicPage.goto("/reports");
      expect(response?.status()).toBe(403);
      await expect(mechanicPage.getByRole("table")).toHaveCount(0);
      const api = await mechanicPage.request.get(
        "/api/v1/export/reports/daily-sales?from=2026-11-27&to=2026-11-27",
      );
      expect(api.status()).toBe(403);
    } finally {
      await mechanicContext.close();
    }
  });
});
