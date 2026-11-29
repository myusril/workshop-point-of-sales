import type { StockTransfer } from "@workshop-pos/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  TransferLegSummary,
  TransferResultCard,
} from "../components/inventory/transfer-result";

const TRANSFER_ID = "11111111-1111-4111-8111-111111111111";
const SOURCE_OUTLET_ID = "22222222-2222-4222-8222-222222222222";
const DESTINATION_OUTLET_ID = "33333333-3333-4333-8333-333333333333";
const SOURCE_PRODUCT_ID = "44444444-4444-4444-8444-444444444444";
const DESTINATION_PRODUCT_ID = "55555555-5555-4555-8555-555555555555";

const transfer: StockTransfer = {
  id: TRANSFER_ID,
  code: "TRF-AB12CD34EF56",
  quantity: 3,
  reason: "Pindah stok ke cabang",
  reference: "SJ-001",
  actorId: "p6_owner",
  actorName: "Rina Wijaya",
  createdAt: "2026-11-30T03:00:00.000Z",
  source: {
    outletId: SOURCE_OUTLET_ID,
    outletName: "Outlet Pusat Dengan Nama Sangat Panjang Untuk Uji Pembungkusan",
    productId: SOURCE_PRODUCT_ID,
    sku: "BRK-001",
    productName:
      "Kampas Rem Depan Original Dengan Deskripsi Produk Yang Sangat Panjang",
    unit: "pcs",
    quantityBefore: 10,
    quantityAfter: 7,
    ledgerEntryId: "66666666-6666-4666-8666-666666666666",
  },
  destination: {
    outletId: DESTINATION_OUTLET_ID,
    outletName: "Outlet Cabang",
    productId: DESTINATION_PRODUCT_ID,
    sku: "BRK-001-CBG",
    productName: "Kampas Rem Depan",
    unit: "pcs",
    quantityBefore: 2,
    quantityAfter: 5,
    ledgerEntryId: "77777777-7777-4777-8777-777777777777",
  },
  replayed: false,
};

describe("transfer result markup", () => {
  it("names both outlets separately and shows the two stock consequences", () => {
    const html = renderToStaticMarkup(<TransferResultCard transfer={transfer} />);

    expect(html).toContain("Transfer tercatat.");
    expect(html).toContain("TRF-AB12CD34EF56");
    expect(html).toContain(`/inventory/transfers/${TRANSFER_ID}`);
    expect(html).toContain("Dari outlet");
    expect(html).toContain("Ke outlet");
    expect(html).toContain("Outlet Pusat Dengan Nama Sangat Panjang");
    expect(html).toContain("Outlet Cabang");
    expect(html).toContain("Stok 10 → 7 pcs");
    expect(html).toContain("Stok 2 → 5 pcs");
    expect(html).toContain("tidak ada nota, pembayaran, pajak, atau pendapatan");
    expect(html).not.toContain("Total stok");
  });

  it("distinguishes an idempotent replay from a new ledger pair", () => {
    const html = renderToStaticMarkup(
      <TransferResultCard transfer={{ ...transfer, replayed: true }} />,
    );

    expect(html).toContain("sudah tercatat sebelumnya");
    expect(html).toContain("tidak ada baris buku besar tambahan");
  });

  it("keeps long outlet and product names in the leg summary without clipping", () => {
    const html = renderToStaticMarkup(
      <TransferLegSummary label="Dari outlet" leg={transfer.source} />,
    );

    expect(html).toContain(
      "Kampas Rem Depan Original Dengan Deskripsi Produk Yang Sangat Panjang",
    );
    expect(html).toContain("BRK-001");
    expect(html).toContain("aria-label=\"Dari outlet: Outlet Pusat");
  });
});
