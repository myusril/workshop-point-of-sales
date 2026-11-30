import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import {
  productResponseSchema,
  sessionPayloadSchema,
  type ProductItem,
} from "@workshop-pos/contracts";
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

function delay(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}

async function createProductViaApi(
  request: APIRequestContext,
  name: string,
): Promise<ProductItem> {
  const suffix = uniqueSuffix().toUpperCase();
  const response = await request.post("/api/v1/catalog/products", {
    data: {
      sku: `OUT-${suffix}`.slice(0, 32),
      name,
      unit: "pcs",
      cost: "10000",
      price: "15000",
      lowStockThreshold: 1,
      openingStock: 3,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  const parsed = productResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error(`Unexpected product payload: ${parsed.error.message}`);
  return parsed.data.item;
}

async function setActiveOutlet(context: BrowserContext, outletId: string): Promise<void> {
  const response = await context.request.post("/api/v1/auth/session/outlet", {
    data: { outletId },
  });
  expect(response.status(), await response.text()).toBe(200);
}

async function ensureActiveOutlet(context: BrowserContext, outletId: string): Promise<void> {
  const session = await readSession(context);
  if (session.session.activeOutletId === outletId) return;
  await setActiveOutlet(context, outletId);
}

async function readSession(context: BrowserContext) {
  const response = await context.request.get("/api/v1/auth/session");
  expect(response.status()).toBe(200);
  const parsed = sessionPayloadSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error(`Unexpected session payload: ${parsed.error.message}`);
  return parsed.data;
}

/** Clears the newest web session's active outlet without touching other rows. */
async function clearActiveOutletForUser(username: string): Promise<void> {
  const client = new Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 3_000 });
  try {
    await client.connect();
    const result = await client.query(
      `update "session" as s
          set "activeOutletId" = null
        where s.id = (
          select inner_s.id
            from "session" as inner_s
            join "user" as u on u.id = inner_s."userId"
           where u.username = $1
           order by inner_s."createdAt" desc
           limit 1
        )`,
      [username],
    );
    expect(result.rowCount).toBe(1);
  } finally {
    await client.end().catch(() => undefined);
  }
}

function outletSelect(page: Page) {
  return page
    .getByRole("complementary", { name: "Bilah samping" })
    .getByLabel("Outlet aktif");
}

async function analyzePage(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target.join(" ")),
  }));
}

test.describe("active outlet control", () => {
  test("owner switches outlet without stale rows, pending disabled state, and a recovery on failure", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    await ensureActiveOutlet(context, SEED_OUTLET_ID);

    const productName = `Produk outlet aktif ${uniqueSuffix()}`;
    await createProductViaApi(context.request, productName);
    const secondOutlet = await createOutletViaApi(context, {
      name: `Zona Cabang Dengan Nama Sangat Panjang Untuk Uji Pemotongan Label ${uniqueSuffix()}`,
    });

    await page.goto(`/catalog?q=${encodeURIComponent(productName)}`);
    const productRow = page.getByRole("row", { name: new RegExp(productName) });
    await expect(productRow).toBeVisible();

    const switcher = outletSelect(page);
    await expect(switcher).toHaveValue(SEED_OUTLET_ID);

    // A delayed response proves the control is disabled and the old label is
    // still paired with the old rows while the switch is pending.
    await page.route("**/api/v1/auth/session/outlet", async (route) => {
      await delay(800);
      await route.continue();
    });

    await switcher.selectOption(secondOutlet.id);
    await expect(switcher).toBeDisabled();
    await expect(page.getByText("Mengganti outlet aktif…")).toBeVisible();
    await expect(productRow).toBeVisible();

    await expect(
      page.getByRole("status").filter({ hasText: `Outlet aktif diganti ke ${secondOutlet.name}.` }),
    ).toBeVisible();
    await page.unroute("**/api/v1/auth/session/outlet");
    await expect(switcher).toBeEnabled();
    await expect(switcher).toHaveValue(secondOutlet.id);
    await expect(productRow).toHaveCount(0);

    const sessionAfterSwitch = await readSession(context);
    expect(sessionAfterSwitch.session.activeOutletId).toBe(secondOutlet.id);

    // A failed switch rolls back to the server value and stays retryable.
    await page.route("**/api/v1/auth/session/outlet", (route) =>
      route.fulfill({ status: 500, contentType: "text/plain", body: "server error" }),
    );
    await switcher.selectOption(SEED_OUTLET_ID);
    const switchError = page.locator(".bo-alert--danger");
    await expect(switchError).toContainText("Terjadi kesalahan pada server");
    await expect(switchError).toContainText("Outlet aktif tidak berubah.");
    await expect(switcher).toHaveValue(secondOutlet.id);
    await expect(switcher).toBeEnabled();
    await expect(productRow).toHaveCount(0);

    await page.unroute("**/api/v1/auth/session/outlet");
    await switcher.selectOption(SEED_OUTLET_ID);
    await expect(
      page.getByRole("status").filter({ hasText: "Outlet aktif diganti ke Outlet Pusat." }),
    ).toBeVisible();
    await expect(switcher).toHaveValue(SEED_OUTLET_ID);
    await expect(productRow).toBeVisible();

    // P7: the report title, panel, export label, and CSV filename all name the
    // switched outlet; no aggregate control appears.
    await switcher.selectOption(secondOutlet.id);
    await expect(
      page.getByRole("status").filter({ hasText: `Outlet aktif diganti ke ${secondOutlet.name}.` }),
    ).toBeVisible();
    await page.goto("/reports");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(secondOutlet.name);
    await expect(
      page.getByRole("region", { name: new RegExp(secondOutlet.name) }),
    ).toHaveCount(1);
    await expect(
      page.getByRole("form", { name: "Filter laporan" }).getByRole("combobox"),
    ).toHaveCount(0);
    const [reportDownload] = await Promise.all([
      page.waitForEvent("download"),
      page
        .getByRole("button", {
          name: `Unduh CSV Penjualan harian untuk ${secondOutlet.name}`,
        })
        .click(),
    ]);
    expect(reportDownload.suggestedFilename()).toMatch(
      /^laporan-penjualan-harian-zona-cabang-dengan-nama-sangat-/,
    );
    expect(reportDownload.suggestedFilename()).not.toContain("outlet-pusat");
  });

  test("single-outlet Cashier and Mechanic see their outlet name and no switcher", async ({
    browser,
    context,
  }) => {
    const baseURL = test.info().project.use.baseURL;
    if (!baseURL) throw new Error("Playwright baseURL is not configured");

    // The seeded Mechanic is locked by the auth lockout suite; use a fresh
    // single-outlet Mechanic so this test never depends on file order.
    await signInWithApi(context, "owner");
    const mechanic = newStaffInput("MECHANIC");
    await createStaffViaApi(context, { ...mechanic, outletIds: [SEED_OUTLET_ID] });

    const accounts = [
      { name: "cashier", signIn: (target: BrowserContext) => signInWithApi(target, "cashier") },
      {
        name: "mechanic",
        signIn: (target: BrowserContext) => signInWithPassword(target, mechanic.username, mechanic.password),
      },
    ];

    for (const account of accounts) {
      const userContext = await browser.newContext({ baseURL });
      const userPage = await userContext.newPage();
      try {
        await account.signIn(userContext);
        await userPage.goto("/");
        await expect(userPage.getByRole("heading", { level: 1, name: "Workshop POS" })).toBeVisible();

        const sidebar = userPage.getByRole("complementary", { name: "Bilah samping" });
        await expect(sidebar.getByText("Outlet aktif", { exact: true })).toBeVisible();
        await expect(sidebar.getByText("Outlet Pusat", { exact: true }).first()).toBeVisible();
        await expect(userPage.getByLabel("Outlet aktif")).toHaveCount(0);
      } finally {
        await userContext.close();
      }
    }
  });

  test("Cashier and Mechanic never see another outlet's catalog rows", async ({ browser }) => {
    const ownerContext = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    try {
      await signInWithApi(ownerContext, "owner");
      const otherOutlet = await createOutletViaApi(ownerContext, {
        name: `Zona Terpisah ${uniqueSuffix()}`,
      });
      await setActiveOutlet(ownerContext, otherOutlet.id);
      const otherProduct = `Produk outlet lain ${uniqueSuffix()}`;
      await createProductViaApi(ownerContext.request, otherProduct);
      await setActiveOutlet(ownerContext, SEED_OUTLET_ID);

      const mechanic = newStaffInput("MECHANIC");
      await createStaffViaApi(ownerContext, { ...mechanic, outletIds: [SEED_OUTLET_ID] });
      const accounts = [
        { signIn: (target: BrowserContext) => signInWithApi(target, "cashier") },
        {
          signIn: (target: BrowserContext) =>
            signInWithPassword(target, mechanic.username, mechanic.password),
        },
      ];

      for (const account of accounts) {
        const userContext = await browser.newContext({
          baseURL: test.info().project.use.baseURL,
        });
        const userPage = await userContext.newPage();
        try {
          await account.signIn(userContext);
          await userPage.goto(`/catalog?q=${encodeURIComponent(otherProduct)}`);
          await expect(
            userPage.getByRole("row", { name: new RegExp(otherProduct) }),
          ).toHaveCount(0);
          await expect(userPage.getByLabel("Outlet aktif")).toHaveCount(0);
        } finally {
          await userContext.close();
        }
      }
    } finally {
      await ownerContext.close();
    }
  });

  test("null active outlet shows an explicit unavailable state, no scoped data, and switch recovery", async ({
    browser,
    context,
  }) => {
    const baseURL = test.info().project.use.baseURL;
    if (!baseURL) throw new Error("Playwright baseURL is not configured");

    await signInWithApi(context, "owner");
    const secondOutlet = await createOutletViaApi(context, {
      name: `Zona Pemulihan ${uniqueSuffix()}`,
    });
    const staff = newStaffInput("ADMIN");
    await createStaffViaApi(context, {
      ...staff,
      outletIds: [SEED_OUTLET_ID, secondOutlet.id],
    });

    const adminContext = await browser.newContext({ baseURL });
    const adminPage = await adminContext.newPage();
    try {
      await signInWithPassword(adminContext, staff.username, staff.password);
      await setActiveOutlet(adminContext, secondOutlet.id);
      await clearActiveOutletForUser(staff.username);

      await adminPage.goto("/");
      const sidebar = adminPage.getByRole("complementary", { name: "Bilah samping" });
      await expect(sidebar.getByText("Outlet aktif tidak tersedia.", { exact: false })).toBeVisible();
      const recovery = sidebar.getByLabel("Outlet aktif");
      await expect(recovery).toHaveValue("");
      await expect(recovery).toBeEnabled();
      await expect(recovery.locator("option", { hasText: "Pilih outlet…" })).toHaveCount(1);
      expect(await recovery.locator("option").count()).toBeGreaterThan(1);

      await adminPage.goto("/reports");
      await expect(adminPage.getByRole("heading", { level: 1, name: "Laporan" })).toBeVisible();
      await expect(adminPage.getByText("Outlet aktif tidak tersedia.").first()).toBeVisible();
      await expect(adminPage.getByRole("table")).toHaveCount(0);
      expect(await analyzePage(adminPage)).toEqual([]);

      await adminPage.goto("/orders/new");
      await expect(adminPage.getByRole("heading", { level: 1, name: "Transaksi baru" })).toBeVisible();
      await expect(adminPage.getByText("Transaksi baru memerlukan outlet aktif.")).toBeVisible();
      expect(await analyzePage(adminPage)).toEqual([]);

      await adminPage.goto("/");
      await sidebar.getByLabel("Outlet aktif").selectOption(SEED_OUTLET_ID);
      await expect(
        adminPage.getByRole("status").filter({ hasText: "Outlet aktif diganti ke Outlet Pusat." }),
      ).toBeVisible();
      await expect(sidebar.getByLabel("Outlet aktif")).toHaveValue(SEED_OUTLET_ID);
      expect((await readSession(adminContext)).session.activeOutletId).toBe(SEED_OUTLET_ID);
    } finally {
      await adminContext.close();
    }
  });

  test("a deactivated active outlet is unavailable until an explicit switch", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    const doomed = await createOutletViaApi(context, {
      name: `Zona Nonaktif ${uniqueSuffix()}`,
    });
    await setActiveOutlet(context, doomed.id);

    const deactivated = await context.request.patch(`/api/v1/outlets/${doomed.id}`, {
      data: { isActive: false },
    });
    expect(deactivated.status(), await deactivated.text()).toBe(200);

    await page.goto("/reports");
    await expect(page.getByText("Outlet aktif tidak tersedia.").first()).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);

    const recovery = outletSelect(page);
    await expect(recovery).toHaveValue("");
    await expect(recovery.locator("option", { hasText: doomed.name })).toHaveCount(0);

    await recovery.selectOption(SEED_OUTLET_ID);
    await expect(
      page.getByRole("status").filter({ hasText: "Outlet aktif diganti ke Outlet Pusat." }),
    ).toBeVisible();
    expect((await readSession(context)).session.activeOutletId).toBe(SEED_OUTLET_ID);
  });

  test("long outlet names and the switcher cause no horizontal overflow at 320–1440 px", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    const longName = `Zona Cabang ${uniqueSuffix()} dengan nama sangat panjang untuk menguji pemotongan label tanpa kehilangan nilai aksesibel`;
    const longOutlet = await createOutletViaApi(context, { name: longName });

    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1, name: "Workshop POS" })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      for (const route of ["/orders/new", "/reports", "/settings"]) {
        await page.goto(route);
        await expect(page.getByRole("heading", { level: 1 }), route).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }

      await page.goto("/");

      if (width < 1024) {
        await page.getByRole("button", { name: "Buka menu navigasi" }).click();
        const drawer = page.getByRole("dialog", { name: "Menu navigasi" });
        await expect(drawer).toBeVisible();
        await expect(drawer.getByLabel("Outlet aktif")).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await page.getByRole("button", { name: "Tutup menu navigasi" }).click();
      } else {
        await expect(outletSelect(page)).toBeVisible();
      }
    }

    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto("/");
    await outletSelect(page).selectOption(longOutlet.id);
    await expect(
      page.getByRole("status").filter({ hasText: `Outlet aktif diganti ke ${longName}.` }),
    ).toBeVisible();

    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expectNoHorizontalOverflow(page);

      for (const route of ["/orders/new", "/reports", "/settings"]) {
        await page.goto(route);
        await expect(page.getByRole("heading", { level: 1 }), route).toBeVisible();
        if (route === "/reports") {
          await expect(page.getByRole("heading", { level: 1 })).toContainText(longName);
          await expect(
            page.getByRole("button", { name: `Unduh CSV Penjualan harian untuk ${longName}` }),
          ).toBeVisible();
        }
        await expectNoHorizontalOverflow(page);
      }

      await page.goto("/");

      if (width < 1024) {
        await page.getByRole("button", { name: "Buka menu navigasi" }).click();
        const drawer = page.getByRole("dialog", { name: "Menu navigasi" });
        const drawerSwitcher = drawer.getByLabel("Outlet aktif");
        await expect(drawerSwitcher).toHaveValue(longOutlet.id);
        await expect(drawerSwitcher.locator(`option[value="${longOutlet.id}"]`)).toHaveText(longName);
        await expectNoHorizontalOverflow(page);
        await page.getByRole("button", { name: "Tutup menu navigasi" }).click();
      } else {
        await expect(outletSelect(page)).toHaveValue(longOutlet.id);
      }
    }
  });

  test("drawer switch failure is visible and announced below 1024 px", async ({ context, page }) => {
    await signInWithApi(context, "owner");
    const secondOutlet = await createOutletViaApi(context, {
      name: `Zona Laci ${uniqueSuffix()}`,
    });
    await setActiveOutlet(context, SEED_OUTLET_ID);

    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu navigasi" });

    await page.route("**/api/v1/auth/session/outlet", (route) =>
      route.fulfill({ status: 500, contentType: "text/plain", body: "server error" }),
    );
    await drawer.getByLabel("Outlet aktif").selectOption(secondOutlet.id);
    await expect(drawer.getByRole("alert")).toContainText("Outlet aktif tidak berubah.");
    await expect(drawer.getByLabel("Outlet aktif")).toHaveValue(SEED_OUTLET_ID);

    await page.unroute("**/api/v1/auth/session/outlet");
    await drawer.getByLabel("Outlet aktif").selectOption(secondOutlet.id);
    await expect(
      drawer
        .getByRole("status")
        .filter({ hasText: `Outlet aktif diganti ke ${secondOutlet.name}.` }),
    ).toBeVisible();
    expect((await readSession(context)).session.activeOutletId).toBe(secondOutlet.id);
  });

  test("settings remounts on switch instead of saving the previous outlet's values", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    const secondOutlet = await createOutletViaApi(context, {
      name: `Zona Setelan ${uniqueSuffix()}`,
    });
    await setActiveOutlet(context, secondOutlet.id);

    const currentResponse = await context.request.get(
      `/api/v1/settings?outletId=${secondOutlet.id}`,
    );
    expect(currentResponse.status()).toBe(200);
    const current = (await currentResponse.json()) as Record<string, unknown>;
    const saved = await context.request.patch("/api/v1/settings", {
      data: {
        outletId: secondOutlet.id,
        taxRate: 15,
        cashierDiscountCapPercent: current.cashierDiscountCapPercent,
        idleTimeoutMinutes: current.idleTimeoutMinutes,
        receiptPaperWidth: current.receiptPaperWidth,
        voidReasonMinLength: current.voidReasonMinLength,
        receiptPrefix: current.receiptPrefix,
        receiptHeaderText: current.receiptHeaderText,
        receiptFooterText: current.receiptFooterText,
      },
    });
    expect(saved.status(), await saved.text()).toBe(200);

    await setActiveOutlet(context, SEED_OUTLET_ID);
    await page.goto("/settings");
    await expect(page.getByLabel("Tarif pajak (%)")).toHaveValue("11");

    await outletSelect(page).selectOption(secondOutlet.id);
    await expect(
      page.getByRole("status").filter({ hasText: `Outlet aktif diganti ke ${secondOutlet.name}.` }),
    ).toBeVisible();
    await expect(page.getByText(`Pengaturan ${secondOutlet.name}.`)).toBeVisible();
    await expect(page.getByLabel("Tarif pajak (%)")).toHaveValue("15");

    await page.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(page.getByText("Pengaturan disimpan dan dicatat di log audit.")).toBeVisible();
    const verify = await context.request.get(`/api/v1/settings?outletId=${secondOutlet.id}`);
    expect(((await verify.json()) as { taxRate: number }).taxRate).toBe(15);
  });

  test("orders/new starts a fresh draft and names the outlet after a switch", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    const secondOutlet = await createOutletViaApi(context, {
      name: `Zona Transaksi ${uniqueSuffix()}`,
    });
    await setActiveOutlet(context, SEED_OUTLET_ID);

    await page.goto("/orders/new");
    await expect(page.getByText(/Outlet aktif: Outlet Pusat/)).toBeVisible();
    await page.getByRole("button", { name: "Tambah Kampas rem depan" }).click();
    await expect(page.getByRole("button", { name: "Hapus Kampas rem depan" })).toBeVisible();

    await outletSelect(page).selectOption(secondOutlet.id);
    await expect(
      page.getByRole("status").filter({ hasText: `Outlet aktif diganti ke ${secondOutlet.name}.` }),
    ).toBeVisible();
    await expect(page.getByText(`Outlet aktif: ${secondOutlet.name}.`)).toBeVisible();
    await expect(
      page.getByText("Keranjang masih kosong. Tambah spare part atau jasa."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Tambah Kampas rem depan" })).toHaveCount(0);
  });

  test("a single-outlet long name truncates with the full value available", async ({ browser, context }) => {
    const baseURL = test.info().project.use.baseURL;
    if (!baseURL) throw new Error("Playwright baseURL is not configured");

    await signInWithApi(context, "owner");
    const longName = `Zona Tunggal ${uniqueSuffix()} dengan nama sangat panjang untuk menguji pemotongan label tanpa kehilangan nilai aksesibel`;
    const longOutlet = await createOutletViaApi(context, { name: longName });
    const staff = newStaffInput("CASHIER");
    await createStaffViaApi(context, { ...staff, outletIds: [longOutlet.id] });

    const cashierContext = await browser.newContext({ baseURL });
    const cashierPage = await cashierContext.newPage();
    try {
      await signInWithPassword(cashierContext, staff.username, staff.password);
      for (const width of [1024, 1440]) {
        await cashierPage.setViewportSize({ width, height: 900 });
        await cashierPage.goto("/");
        await expect(cashierPage.getByRole("heading", { level: 1, name: "Workshop POS" })).toBeVisible();
        await expect(cashierPage.getByLabel("Outlet aktif")).toHaveCount(0);

        const value = cashierPage.locator(".bo-outlet__value");
        await expect(value).toBeVisible();
        await expect(value).toHaveAttribute("title", longName);
        await expect(value).toHaveText(longName);
        const truncation = await value.evaluate((element) => ({
          overflow: getComputedStyle(element).textOverflow,
          clipped: element.scrollWidth > element.clientWidth,
        }));
        expect(truncation.overflow).toBe("ellipsis");
        expect(truncation.clipped).toBe(true);
        await expectNoHorizontalOverflow(cashierPage);
      }
    } finally {
      await cashierContext.close();
    }
  });
});
