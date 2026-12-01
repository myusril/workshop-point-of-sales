import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import {
  outletListResponseSchema,
  productResponseSchema,
  sessionPayloadSchema,
  type ProductItem,
} from "@workshop-pos/contracts";

import { SEED_OUTLET_ID, uniqueSuffix } from "./env";
import {
  createOutletViaApi,
  createStaffViaApi,
  expectNoHorizontalOverflow,
  newStaffInput,
  signInWithApi,
  signInWithPassword,
} from "./helpers";

async function createProductViaApi(
  request: APIRequestContext,
  input: { name: string; openingStock: number },
): Promise<ProductItem> {
  const suffix = uniqueSuffix().toUpperCase();
  const response = await request.post("/api/v1/catalog/products", {
    data: {
      sku: `TRF-${suffix}`.slice(0, 32),
      name: input.name,
      unit: "pcs",
      cost: "10000",
      price: "20000",
      lowStockThreshold: null,
      openingStock: input.openingStock,
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  const parsed = productResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(`Unexpected product payload: ${parsed.error.message}`);
  }
  return parsed.data.item;
}

async function setActiveOutlet(context: BrowserContext, outletId: string): Promise<void> {
  const response = await context.request.post("/api/v1/auth/session/outlet", {
    data: { outletId },
  });
  expect(response.status(), await response.text()).toBe(200);
}

/** A single-outlet session refuses a no-op switch, so only switch when needed. */
async function ensureActiveOutlet(
  context: BrowserContext,
  outletId: string,
): Promise<void> {
  const response = await context.request.get("/api/v1/auth/session");
  expect(response.status(), await response.text()).toBe(200);
  const parsed = sessionPayloadSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(`Unexpected session payload: ${parsed.error.message}`);
  }
  if (parsed.data.session.activeOutletId === outletId) return;
  await setActiveOutlet(context, outletId);
}

async function deactivateOutletViaApi(
  context: BrowserContext,
  outletId: string,
): Promise<void> {
  const response = await context.request.patch(`/api/v1/outlets/${outletId}`, {
    data: { isActive: false },
  });
  expect(response.status(), await response.text()).toBe(200);
}

async function createOutletWithProduct(
  context: BrowserContext,
  options: { withProduct: boolean; name?: string },
): Promise<{ outlet: { id: string; name: string }; product: ProductItem | null }> {
  const outlet = await createOutletViaApi(context, {
    name:
      options.name ??
      `Cabang Transfer Dengan Nama Sangat Panjang Untuk Uji Tampilan ${uniqueSuffix()}`,
  });

  if (!options.withProduct) return { outlet, product: null };

  await ensureActiveOutlet(context, outlet.id);
  const product = await createProductViaApi(context.request, {
    name: `Produk Tujuan ${uniqueSuffix()}`,
    openingStock: 0,
  });
  await ensureActiveOutlet(context, SEED_OUTLET_ID);
  return { outlet, product };
}

function transferForm(page: Page) {
  return page.getByRole("form", { name: "Formulir transfer stok" });
}

async function fillTransfer(
  form: ReturnType<typeof transferForm>,
  input: {
    sourceOutletId?: string;
    sourceProductId: string;
    destinationOutletId: string;
    destinationProductId?: string;
    quantity: string;
    reason?: string;
  },
): Promise<void> {
  await form
    .getByLabel("Outlet sumber")
    .selectOption(input.sourceOutletId ?? SEED_OUTLET_ID);
  await form.getByLabel("Produk sumber").selectOption(input.sourceProductId);
  await form.getByLabel("Outlet tujuan").selectOption(input.destinationOutletId);
  if (input.destinationProductId) {
    await form.getByLabel("Produk tujuan").selectOption(input.destinationProductId);
  }
  await form.getByLabel("Jumlah transfer").fill(input.quantity);
  await form.getByLabel("Alasan transfer").fill(input.reason ?? "Pindah stok ke cabang");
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

test.describe("manual stock transfer", () => {
  test("Owner posts a transfer, sees both ledger consequences, and follows the shared reference", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    await ensureActiveOutlet(context, SEED_OUTLET_ID);

    const sourceProduct = await createProductViaApi(context.request, {
      name: `Produk Sumber Transfer ${uniqueSuffix()}`,
      openingStock: 10,
    });
    const destination = await createOutletWithProduct(context, { withProduct: true });
    if (!destination.product) throw new Error("destination product was not created");

    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/inventory/transfers");
    await expect(page.getByRole("heading", { level: 1, name: "Transfer stok" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const form = transferForm(page);
    await fillTransfer(form, {
      sourceProductId: sourceProduct.id,
      destinationOutletId: destination.outlet.id,
      destinationProductId: destination.product.id,
      quantity: "3",
    });
    await expect(form.getByText(/Stok sumber saat ini 10/)).toBeVisible();
    await expect(form.getByText(/Stok tujuan saat ini 0/)).toBeVisible();
    expect(await analyzePage(page)).toEqual([]);

    await form.getByRole("button", { name: "Simpan transfer" }).click();

    const result = form.getByRole("status");
    await expect(result).toContainText("Transfer tercatat.");
    await expect(result).toContainText("Stok 10 → 7 pcs");
    await expect(result).toContainText("Stok 0 → 3 pcs");
    await expect(result).toContainText(destination.outlet.name);
    await expect(result).toContainText("tidak ada nota, pembayaran, pajak, atau pendapatan");

    const detailLink = result.getByRole("link", { name: /^TRF-/ });
    const code = (await detailLink.textContent())?.trim() ?? "";
    expect(code).toMatch(/^TRF-[0-9A-F]{12}$/);
    await page.goto((await detailLink.getAttribute("href")) ?? "/inventory/transfers");

    await expect(page.getByRole("heading", { level: 1, name: `Transfer ${code}` })).toBeVisible();
    await expect(page.getByText("Dari outlet")).toBeVisible();
    await expect(page.getByText("Ke outlet")).toBeVisible();
    await expect(page.getByRole("main").getByText(destination.outlet.name)).toBeVisible();
    await expect(page.getByText("Stok 10 → 7 pcs")).toBeVisible();
    await expect(page.getByText("Stok 0 → 3 pcs")).toBeVisible();
    expect(await analyzePage(page)).toEqual([]);

    await page.setViewportSize({ width: 1440, height: 900 });
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await expectNoHorizontalOverflow(page);
    await expect(page.getByText("Dari outlet")).toBeVisible();

    // The source outlet ledger shows its own leg and links to the document.
    // Ledger row assertions use the ruled table at desktop width; the stacked
    // record variant is covered by the web-parity width sweep.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/inventory");
    const ledger = page.getByRole("region", { name: "Buku besar stok" });
    const sourceRow = ledger.getByRole("row").filter({ hasText: code });
    await expect(sourceRow).toContainText("Transfer keluar");
    await expect(sourceRow).toContainText(code);
    await sourceRow.getByRole("link", { name: `Buka transfer ${code}` }).click();
    await expect(page.getByRole("heading", { level: 1, name: `Transfer ${code}` })).toBeVisible();

    // The destination outlet ledger shows the paired leg with the same code.
    await ensureActiveOutlet(context, destination.outlet.id);
    await page.goto("/inventory");
    const destinationLedger = page.getByRole("region", { name: "Buku besar stok" });
    const destinationRow = destinationLedger
      .getByRole("row")
      .filter({ hasText: code });
    await expect(destinationRow).toContainText("Transfer masuk");
    await expect(destinationRow).toContainText(code);

    await ensureActiveOutlet(context, SEED_OUTLET_ID);
  });

  test("an outlet with no active destination product blocks the form and source stock is enforced", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    await ensureActiveOutlet(context, SEED_OUTLET_ID);

    const sourceProduct = await createProductViaApi(context.request, {
      name: `Produk Sumber Kecil ${uniqueSuffix()}`,
      openingStock: 2,
    });
    const emptyDestination = await createOutletWithProduct(context, {
      withProduct: false,
    });

    await page.goto("/inventory/transfers");
    const form = transferForm(page);
    await form.getByLabel("Outlet sumber").selectOption(SEED_OUTLET_ID);
    await form.getByLabel("Produk sumber").selectOption(sourceProduct.id);
    await form.getByLabel("Outlet tujuan").selectOption(emptyDestination.outlet.id);

    await expect(
      form.getByText(/Belum ada produk aktif di outlet tujuan/).first(),
    ).toBeVisible();
    await expect(form.getByRole("button", { name: "Simpan transfer" })).toBeDisabled();

    // Give the destination outlet a product, then exercise the source check.
    await ensureActiveOutlet(context, emptyDestination.outlet.id);
    const destinationProduct = await createProductViaApi(context.request, {
      name: `Produk Tujuan Baru ${uniqueSuffix()}`,
      openingStock: 0,
    });
    await ensureActiveOutlet(context, SEED_OUTLET_ID);

    await page.reload();
    const reloaded = transferForm(page);
    await fillTransfer(reloaded, {
      sourceProductId: sourceProduct.id,
      destinationOutletId: emptyDestination.outlet.id,
      destinationProductId: destinationProduct.id,
      quantity: "99",
    });
    await expect(
      reloaded.getByText(/Stok sumber tidak cukup: tersedia 2, diminta 99/),
    ).toBeVisible();
    await expect(reloaded.getByRole("button", { name: "Simpan transfer" })).toBeDisabled();
  });

  test("Cashier and Mechanic are denied on the page and the API", async ({
    browser,
    context,
  }) => {
    // The shared seed Mechanic is locked by the earlier auth suite, so create
    // fresh single-outlet staff for this denial check instead of reusing it.
    await signInWithApi(context, "owner");
    for (const role of ["CASHIER", "MECHANIC"] as const) {
      const staff = newStaffInput(role);
      await createStaffViaApi(context, staff);
      const staffContext = await browser.newContext();
      try {
        await signInWithPassword(staffContext, staff.username, staff.password);
        const page = await staffContext.newPage();
        const response = await page.goto("/inventory/transfers");
        expect(response?.status()).toBe(403);
        await expect(page.getByRole("heading", { level: 1, name: "Akses ditolak" })).toBeVisible();
        await expect(page.getByText("Halaman stok hanya dapat dibuka oleh Admin atau Pemilik.")).toBeVisible();

        const api = await staffContext.request.post("/api/v1/inventory/transfers", {
          data: {
            sourceOutletId: SEED_OUTLET_ID,
            destinationOutletId: SEED_OUTLET_ID,
            sourceProductId: "11111111-1111-4111-8111-111111111111",
            destinationProductId: "22222222-2222-4222-8222-222222222222",
            quantity: 1,
            reason: "Uji izin",
            idempotencyKey: `denial-${role}-${uniqueSuffix()}`,
          },
        });
        expect(api.status(), await api.text()).toBe(403);
      } finally {
        await staffContext.close();
      }
    }
  });

  test("a failed or offline submission keeps the form values and changes no ledger", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    await ensureActiveOutlet(context, SEED_OUTLET_ID);

    const sourceProduct = await createProductViaApi(context.request, {
      name: `Produk Sumber Gagal ${uniqueSuffix()}`,
      openingStock: 4,
    });
    const destination = await createOutletWithProduct(context, { withProduct: true });
    if (!destination.product) throw new Error("destination product was not created");

    await page.goto("/inventory/transfers");
    const form = transferForm(page);
    await fillTransfer(form, {
      sourceProductId: sourceProduct.id,
      destinationOutletId: destination.outlet.id,
      destinationProductId: destination.product.id,
      quantity: "2",
    });

    // A field-level rejection shows a focused summary with a link to the field.
    await form.getByLabel("Referensi (opsional)").fill("x".repeat(101));
    await form.getByRole("button", { name: "Simpan transfer" }).click();
    const summary = form.getByRole("alert");
    await expect(summary).toContainText("Periksa 1 kolom yang ditandai.");
    await expect(summary).toBeFocused();
    await summary.getByRole("link", { name: /Referensi:/ }).click();
    await expect(form.getByLabel("Referensi (opsional)")).toBeFocused();
    await form.getByLabel("Referensi (opsional)").fill("");

    await page.route("**/api/v1/inventory/transfers", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "INTERNAL", message: "Terjadi kesalahan pada server." },
        }),
      }),
    );
    await form.getByRole("button", { name: "Simpan transfer" }).click();
    await expect(form.getByRole("alert")).toContainText("Transfer tidak tersimpan.");
    await expect(form.getByRole("alert")).toContainText("Terjadi kesalahan pada server.");
    await expect(form.getByLabel("Jumlah transfer")).toHaveValue("2");
    await expect(form.getByRole("status")).toHaveCount(0);

    await page.unroute("**/api/v1/inventory/transfers");
    await page.route("**/api/v1/inventory/transfers", (route) => route.abort());
    await form.getByRole("button", { name: "Simpan transfer" }).click();
    await expect(form.getByRole("alert")).toContainText("Tidak dapat terhubung.");
    await expect(form.getByLabel("Jumlah transfer")).toHaveValue("2");
    await page.unroute("**/api/v1/inventory/transfers");

    // Connectivity loss disables the server-only action with a visible reason.
    await context.setOffline(true);
    await expect(form.locator(".bo-alert--warning")).toContainText(
      "Anda sedang offline. Transfer membutuhkan server",
    );
    await expect(form.getByRole("button", { name: "Simpan transfer" })).toBeDisabled();
    await context.setOffline(false);
    await expect(form.getByRole("button", { name: "Simpan transfer" })).toBeEnabled();

    // The source ledger still shows only the opening stock, not a failed leg.
    await page.goto("/inventory");
    const ledger = page.getByRole("region", { name: "Buku besar stok" });
    const sourceRow = ledger.getByRole("row").filter({ hasText: sourceProduct.sku });
    await expect(sourceRow).toContainText("Stok masuk");
    await expect(sourceRow).not.toContainText("Transfer keluar");
  });

  test("Owner can transfer out of a deactivated source into the one active outlet (D-16)", async ({
    context,
    page,
  }) => {
    await signInWithApi(context, "owner");
    await ensureActiveOutlet(context, SEED_OUTLET_ID);

    const destinationProduct = await createProductViaApi(context.request, {
      name: `Produk Tujuan D-16 ${uniqueSuffix()}`,
      openingStock: 0,
    });
    const sourceOutlet = await createOutletViaApi(context, {
      name: `Cabang Nonaktif ${uniqueSuffix()}`,
    });
    await ensureActiveOutlet(context, sourceOutlet.id);
    const sourceProduct = await createProductViaApi(context.request, {
      name: `Produk Sumber Nonaktif ${uniqueSuffix()}`,
      openingStock: 3,
    });
    await ensureActiveOutlet(context, SEED_OUTLET_ID);
    await deactivateOutletViaApi(context, sourceOutlet.id);

    // The suite shares one database. Leave exactly one active outlet (the seed)
    // so this test really exercises the Owner inactive-source branch; the old
    // "two active outlets" gate would render the empty state here.
    const before = outletListResponseSchema.parse(
      await (await context.request.get("/api/v1/outlets")).json(),
    );
    for (const outlet of before.items) {
      if (outlet.isActive && outlet.id !== SEED_OUTLET_ID) {
        await deactivateOutletViaApi(context, outlet.id);
      }
    }
    const after = outletListResponseSchema.parse(
      await (await context.request.get("/api/v1/outlets")).json(),
    );
    const stillActive = after.items.filter((outlet) => outlet.isActive);
    expect(stillActive).toHaveLength(1);
    expect(stillActive[0]?.id).toBe(SEED_OUTLET_ID);

    await page.goto("/inventory/transfers");
    const form = transferForm(page);
    await expect(form).toBeVisible();
    await expect(
      page.getByText("Transfer membutuhkan minimal dua outlet aktif."),
    ).toHaveCount(0);

    await fillTransfer(form, {
      sourceOutletId: sourceOutlet.id,
      sourceProductId: sourceProduct.id,
      destinationOutletId: SEED_OUTLET_ID,
      destinationProductId: destinationProduct.id,
      quantity: "1",
      reason: "Pindahkan sisa stok cabang nonaktif",
    });
    await form.getByRole("button", { name: "Simpan transfer" }).click();

    const result = form.getByRole("status");
    await expect(result).toContainText("Transfer tercatat.");
    await expect(result).toContainText("Stok 3 → 2 pcs");
    await expect(result).toContainText("Stok 0 → 1 pcs");
    await expect(result).toContainText(sourceOutlet.name);
  });
});
