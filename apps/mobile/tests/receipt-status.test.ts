import type { OrderDetail } from "@workshop-pos/contracts";

import {
  loadServerReceiptStatus,
  ReceiptStatusUnverifiedError,
  receiptAppearance,
} from "@/src/printing/receipt-status";

function detail(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return {
    status: "PAID",
    printCount: 0,
    receiptAvailable: true,
    ...overrides,
  } as OrderDetail;
}

describe("receipt status before printing (H6)", () => {
  it("marks a server-voided order as DIBATALKAN even when the outbox is applied", () => {
    const appearance = receiptAppearance({
      localState: "APPLIED",
      serverStatus: "VOID",
      localPrintCount: 0,
      serverPrintCount: 0,
    });
    expect(appearance.voided).toBe(true);
  });

  it("keeps a locally voided conflict marked without asking the server", () => {
    const appearance = receiptAppearance({
      localState: "VOIDED",
      serverStatus: null,
      localPrintCount: 1,
      serverPrintCount: null,
    });
    expect(appearance).toEqual({ voided: true, isReprint: true });
  });

  it("treats the server reprint count as a copy marker", () => {
    const appearance = receiptAppearance({
      localState: "APPLIED",
      serverStatus: "PAID",
      localPrintCount: 0,
      serverPrintCount: 3,
    });
    expect(appearance).toEqual({ voided: false, isReprint: true });
  });

  it("returns the server status and print count for a synced order", async () => {
    const result = await loadServerReceiptStatus(
      { orderDetail: async () => detail({ status: "VOID", printCount: 2 }) },
      "order-1",
    );
    expect(result.status).toBe("VOID");
    expect(result.printCount).toBe(2);
  });

  it("fails closed when the server status cannot be checked offline", async () => {
    await expect(
      loadServerReceiptStatus(
        {
          orderDetail: async () => {
            throw new Error("Network request failed");
          },
        },
        "order-1",
      ),
    ).rejects.toBeInstanceOf(ReceiptStatusUnverifiedError);
    await expect(
      loadServerReceiptStatus(
        {
          orderDetail: async () => {
            throw new Error("Network request failed");
          },
        },
        "order-1",
      ),
    ).rejects.toThrow("Status transaksi belum dapat diverifikasi");
  });

  it("refuses a receipt the server no longer offers as available", async () => {
    await expect(
      loadServerReceiptStatus(
        { orderDetail: async () => detail({ status: "DRAFT", receiptAvailable: false }) },
        "order-1",
      ),
    ).rejects.toThrow("Struk belum tersedia di server");
  });
});
