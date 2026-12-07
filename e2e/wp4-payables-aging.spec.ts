import { expect, test } from "@playwright/test";
import { authFile } from "./support/paths";
import { chooseOption } from "./support/ui-library";
import {
  createPayable,
  createPurchaseOrder,
  createSupplier,
  isoDaysFromToday,
  receiveGoods,
  recordPayment,
  uniqueSuffix,
} from "./support/purchasing";
import { E2E_PARTS } from "./support/fixtures";

test.describe.configure({ timeout: 120_000 });

test.describe("WP4 payables, payments, and aging", () => {
  test.use({ storageState: authFile("owner") });

  test("partial payment, overpayment rejection, full payment, and aging buckets", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const supplier = await createSupplier(page, { name: `Payable Supplier ${suffix}` });
    const order = await createPurchaseOrder(page, {
      supplierName: supplier.name,
      lines: [
        {
          sku: E2E_PARTS.oil.sku,
          name: E2E_PARTS.oil.name,
          quantity: "10",
          unitCost: "65000",
        },
      ],
    });
    await receiveGoods(page, { [E2E_PARTS.oil.sku]: "10" });
    const poUrl = `/purchasing/purchase-orders/${order.id}`;

    const invoiceOne = `SUP-${suffix}-A`;
    await createPayable(page, {
      invoiceNumber: invoiceOne,
      issuedAt: isoDaysFromToday(-30),
      dueDate: isoDaysFromToday(-15),
      total: "650000",
    });
    await expect(page.getByText("Utang supplier berhasil dicatat.")).toBeVisible();
    await expect(page.getByText("Rp 650.000", { exact: true }).first()).toBeVisible();

    await recordPayment(page, {
      amount: "200000",
      method: "transfer",
      reference: `TRX-${suffix}`,
    });
    await expect(page.getByText("Pembayaran supplier berhasil dicatat.")).toBeVisible();
    await expect(page.getByText("Dibayar sebagian").first()).toBeVisible();
    await expect(page.getByText("Rp 450.000", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("row", { name: /Transfer/ })).toHaveCount(1);

    await page.getByRole("button", { name: "Catat pembayaran" }).click();
    const overpayDialog = page.getByRole("dialog");
    await overpayDialog.getByLabel("Nominal pembayaran").fill("999999");
    await expect(overpayDialog.getByText("Nominal melebihi sisa utang Rp 450.000.")).toBeVisible();
    await overpayDialog.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(
      overpayDialog.getByText("Nominal pembayaran melebihi sisa utang.", { exact: false }).first(),
    ).toBeVisible();
    await overpayDialog.getByRole("button", { name: "Tutup" }).click();
    await expect(page.getByRole("row", { name: /Transfer/ })).toHaveCount(1);

    await recordPayment(page, {
      amount: "450000",
      method: "transfer",
      reference: `TRX-FULL-${suffix}`,
    });
    await expect(page.getByText("Lunas").first()).toBeVisible();
    await expect(page.getByText("Rp 0", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Catat pembayaran" })).toHaveCount(0);
    await expect(page.getByRole("row", { name: /Transfer/ })).toHaveCount(2);

    await page.goto(poUrl);
    const overdueInvoice = `SUP-${suffix}-B`;
    await createPayable(page, {
      invoiceNumber: overdueInvoice,
      issuedAt: isoDaysFromToday(-30),
      dueDate: isoDaysFromToday(-15),
      total: "100000",
    });

    await page.goto(poUrl);
    const currentInvoice = `SUP-${suffix}-C`;
    await createPayable(page, {
      invoiceNumber: currentInvoice,
      issuedAt: isoDaysFromToday(0),
      dueDate: isoDaysFromToday(10),
      total: "50000",
    });

    await page.goto("/purchasing/aging");
    await expect(page.getByRole("heading", { level: 1, name: "Aging Utang Usaha" })).toBeVisible();
    await expect(page.getByText("Per tanggal")).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(overdueInvoice) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(currentInvoice) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(invoiceOne) })).toHaveCount(0);

    await chooseOption(page, "Filter bucket aging", "1–30 hari");
    await page.getByRole("button", { name: "Terapkan filter" }).click();
    await expect(page).toHaveURL(/bucket=overdue_1_30/);
    await expect(page.getByRole("row", { name: new RegExp(overdueInvoice) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(currentInvoice) })).toHaveCount(0);
    await expect(page.getByText(/hari lewat jatuh tempo/).first()).toBeVisible();

    await page.goto("/purchasing/aging?bucket=current");
    await expect(page.getByRole("row", { name: new RegExp(currentInvoice) })).toBeVisible();
    await expect(page.getByRole("row", { name: new RegExp(overdueInvoice) })).toHaveCount(0);
  });
});
