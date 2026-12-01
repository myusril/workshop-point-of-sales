import type { DailySalesReport } from "@workshop-pos/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { OrdersOpsStrip } from "../components/orders/orders-ops-strip";

const report = {
  report: "daily-sales",
  outlet: { id: "11111111-1111-4111-8111-111111111111", name: "Outlet Pusat" },
  from: "2026-12-01",
  to: "2026-12-01",
  generatedAt: "2026-12-01T03:00:00.000Z",
  days: [],
  totals: {
    countsByStatus: {
      DRAFT: 1,
      ESTIMATED: 0,
      APPROVED: 0,
      IN_PROGRESS: 1,
      COMPLETED: 1,
      PAID: 2,
      VOID: 1,
    },
    figures: {
      orderCount: 2,
      grossSales: "999999999999",
      discounts: "0",
      tax: "0",
      netSales: "999999999999",
    },
  },
} satisfies DailySalesReport;

describe("OrdersOpsStrip", () => {
  it("renders one summary with 12-digit money and the unpaid count", () => {
    const html = renderToStaticMarkup(<OrdersOpsStrip report={report} error={null} />);
    expect(html.match(/bo-summary__item/g)?.length).toBe(4);
    expect(html).toContain("Rp\u00a0999.999.999.999");
    expect(html).toContain("Belum lunas");
    expect(html).toContain("3");
  });

  it("uses em dashes and an explicit message when the report fails", () => {
    const html = renderToStaticMarkup(
      <OrdersOpsStrip report={null} error="Ringkasan operasional gagal dimuat. Angka tidak ditampilkan." />,
    );
    expect(html).toContain("—");
    expect(html).not.toContain("Rp\u00a00");
    expect(html).toContain("Ringkasan operasional gagal dimuat");
  });
});
