import type { OrderDetail } from "@workshop-pos/contracts";

import type { MobileEndpoints } from "@/src/api/endpoints";
import type { OutboxState } from "@/src/db/repository";

/**
 * Receipt appearance from server and local status (H6).
 *
 * `voided` used to come only from the local outbox, so an order voided in the
 * back office reprints as a paid receipt. Before printing a synced receipt the
 * screen asks the server for the order status; when that check cannot run, the
 * screen fails closed instead of issuing an unvoided copy.
 */

export interface ReceiptAppearance {
  voided: boolean;
  isReprint: boolean;
}

export interface ServerReceiptStatus {
  status: OrderDetail["status"];
  printCount: number;
  receiptAvailable: boolean;
}

export class ReceiptStatusUnverifiedError extends Error {
  constructor(
    message = "Status transaksi belum dapat diverifikasi. Sambungkan ke internet lalu coba lagi; salinan tidak dicetak.",
  ) {
    super(message);
    this.name = "ReceiptStatusUnverifiedError";
  }
}

export async function loadServerReceiptStatus(
  endpoints: Pick<MobileEndpoints, "orderDetail">,
  orderId: string,
): Promise<ServerReceiptStatus> {
  let detail: OrderDetail;
  try {
    detail = await endpoints.orderDetail(orderId);
  } catch {
    // Offline, expired session, or a server error: none of them prove the
    // order is still PAID, so no document may be produced.
    throw new ReceiptStatusUnverifiedError();
  }
  if (!detail.receiptAvailable && detail.status !== "VOID") {
    throw new ReceiptStatusUnverifiedError(
      "Struk belum tersedia di server. Periksa status transaksi di back office.",
    );
  }
  return {
    status: detail.status,
    printCount: detail.printCount,
    receiptAvailable: detail.receiptAvailable,
  };
}

export function receiptAppearance(input: {
  localState: OutboxState | undefined;
  serverStatus: string | null;
  localPrintCount: number;
  serverPrintCount: number | null;
}): ReceiptAppearance {
  return {
    voided: input.localState === "VOIDED" || input.serverStatus === "VOID",
    isReprint: Math.max(input.localPrintCount, input.serverPrintCount ?? 0) > 0,
  };
}
