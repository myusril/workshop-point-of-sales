import { and, eq, sql } from "drizzle-orm";
import { NextRequest } from "next/server";
import {
  formatMoney,
  formatQuantity,
  parseMoney,
  parseQuantity,
  roundHalfUpDiv,
} from "@workshop/domain";
import { getDb } from "@/server/db";
import {
  inventoryStock,
  mechanics,
  parts,
  payments,
  purchaseOrders,
  serviceTransactionItems,
  serviceTransactions,
  stockMovements,
  supplierInvoices,
  suppliers,
} from "@/server/db/schema";
import { seedWp3, type Wp3Fixture } from "./wp3-fixtures";

export type Wp5Fixture = Wp3Fixture & {
  mechanicA2Id: string;
  supplierAId: string;
  supplierBId: string;
  formulaPartId: string;
  limitPartId: string;
  range: { from: string; to: string };
  today: string;
  yesterday: string;
};

export const baseUrl = "http://localhost:3000";

export function wp5Request(path: string, options: { cookie?: string } = {}): NextRequest {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  return new NextRequest(`${baseUrl}${path}`, { method: "GET", headers });
}

export function reportContext(report: string) {
  return { params: Promise.resolve({ report }) };
}

export function jakartaDayOffset(offsetDays: number): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [year, month, day] = today.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + offsetDays))
    .toISOString()
    .slice(0, 10);
}

function instant(day: string, hour = 10, minute = 0): Date {
  return new Date(
    `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+07:00`,
  );
}

type LineSpec =
  | {
      kind: "labour";
      description: string;
      mechanicId: string | null;
      quantity: string;
      unitPrice: string;
    }
  | {
      kind: "part";
      partId: string;
      description: string;
      quantity: string;
      unitPrice: string;
      unitCost: string;
    };

type PaymentSpec = {
  method: "cash" | "transfer" | "qris" | "debit" | "credit";
  amount: string;
  reference?: string;
};

type TransactionSpec = {
  outletId: string;
  invoiceNumber: string;
  createdAt: Date;
  lines: LineSpec[];
  payments: PaymentSpec[];
  taxInclusive?: boolean;
  void?: {
    voidedAt: Date;
    voidedBy: string;
    reason: string;
    refundMethod?: "cash" | "transfer" | "qris" | "debit" | "credit";
    refundReference?: string;
  };
};

async function insertTransaction(fixture: Wp5Fixture, spec: TransactionSpec): Promise<void> {
  const db = getDb();
  const customerId =
    spec.outletId === fixture.outletAId ? fixture.customerA1Id : fixture.customerB1Id;
  const vehicleId = spec.outletId === fixture.outletAId ? fixture.vehicleA1Id : fixture.vehicleB1Id;

  const lineTotals = spec.lines.map((line) =>
    roundHalfUpDiv(parseQuantity(line.quantity) * parseMoney(line.unitPrice), 1000n),
  );
  const subtotal = lineTotals.reduce((sum, value) => sum + value, 0n);
  const tax = spec.taxInclusive ? 0n : roundHalfUpDiv(subtotal * 1100n, 10000n);
  const total = spec.taxInclusive ? subtotal : subtotal + tax;
  const paid = spec.payments.reduce((sum, payment) => sum + parseMoney(payment.amount), 0n);
  const paymentStatus = paid === 0n ? "unpaid" : paid >= total ? "paid" : "partial";
  const status = spec.void ? "void" : "final";

  const [transaction] = await db
    .insert(serviceTransactions)
    .values({
      outletId: spec.outletId,
      customerId,
      vehicleId,
      invoiceNumber: spec.invoiceNumber,
      status,
      paymentStatus,
      subtotal: formatMoney(subtotal),
      discountAmount: "0.00",
      taxRate: "11.00",
      taxInclusive: spec.taxInclusive ?? false,
      taxAmount: formatMoney(tax),
      total: formatMoney(total),
      notes: "WP5 synthetic fixture",
      createdAt: spec.createdAt,
      voidedAt: spec.void?.voidedAt ?? null,
      voidedBy: spec.void?.voidedBy ?? null,
      voidReason: spec.void?.reason ?? null,
      refundMethod: spec.void?.refundMethod ?? null,
      refundReference: spec.void?.refundReference ?? null,
      createdBy: fixture.ownerId,
    })
    .returning({ id: serviceTransactions.id });
  if (!transaction) throw new Error("WP5 transaction fixture failed");

  await db.insert(serviceTransactionItems).values(
    spec.lines.map((line, index) =>
      line.kind === "labour"
        ? {
            transactionId: transaction.id,
            lineType: "labour" as const,
            partId: null,
            description: line.description,
            mechanicId: line.mechanicId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            unitCost: null,
            discountAmount: "0.00",
            lineTotal: formatMoney(lineTotals[index] ?? 0n),
          }
        : {
            transactionId: transaction.id,
            lineType: "part" as const,
            partId: line.partId,
            description: line.description,
            mechanicId: null,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            unitCost: line.unitCost,
            discountAmount: "0.00",
            lineTotal: formatMoney(lineTotals[index] ?? 0n),
          },
    ),
  );

  for (const payment of spec.payments) {
    await db.insert(payments).values({
      outletId: spec.outletId,
      transactionId: transaction.id,
      method: payment.method,
      amount: payment.amount,
      reference: payment.reference ?? null,
      paidAt: spec.createdAt,
      createdAt: spec.createdAt,
      createdBy: fixture.ownerId,
      voidedAt: spec.void?.voidedAt ?? null,
      voidedBy: spec.void?.voidedBy ?? null,
    });
  }

  for (const line of spec.lines) {
    if (line.kind !== "part") continue;
    const quantity = parseQuantity(line.quantity);
    await applyStockMovement(
      spec.outletId,
      line.partId,
      "sale",
      -quantity,
      line.unitCost,
      transaction.id,
      spec.createdAt,
      fixture.ownerId,
      0,
      0,
    );
    if (spec.void) {
      await applyStockMovement(
        spec.outletId,
        line.partId,
        "void",
        quantity,
        line.unitCost,
        transaction.id,
        spec.void.voidedAt,
        fixture.ownerId,
        0,
        0,
      );
    }
  }
}

async function applyStockMovement(
  outletId: string,
  partId: string,
  type: "opening" | "sale" | "void" | "receipt" | "adjustment" | "transfer",
  delta: bigint,
  unitCost: string,
  referenceId: string | null,
  createdAt: Date,
  createdBy: string,
  minimumQuantity: number,
  initialQuantity: number,
): Promise<void> {
  const db = getDb();
  await db
    .insert(inventoryStock)
    .values({
      outletId,
      partId,
      quantityOnHand: String(initialQuantity),
      minimumQuantity: String(minimumQuantity),
    })
    .onConflictDoNothing();
  const [stock] = await db
    .select({ id: inventoryStock.id, quantityOnHand: inventoryStock.quantityOnHand })
    .from(inventoryStock)
    .where(and(eq(inventoryStock.outletId, outletId), eq(inventoryStock.partId, partId)))
    .limit(1);
  if (!stock) throw new Error("WP5 stock fixture failed");
  await db
    .update(inventoryStock)
    .set({
      quantityOnHand: formatQuantity(parseQuantity(stock.quantityOnHand) + delta),
      updatedAt: createdAt,
    })
    .where(eq(inventoryStock.id, stock.id));
  await db.insert(stockMovements).values({
    outletId,
    partId,
    type,
    quantityDelta: formatQuantity(delta),
    unitCost,
    referenceType: "service_transaction",
    referenceId,
    note: null,
    createdBy,
    createdAt,
  });
}

async function insertSupplierWithInvoices(
  outletId: string,
  supplierName: string,
  poNumber: string,
  invoices: {
    invoiceNumber: string;
    dueDate: string;
    total: string;
    paidAmount: string;
    status: "unpaid" | "partial" | "paid" | "void";
  }[],
  ownerId: string,
): Promise<string> {
  const db = getDb();
  const [supplier] = await db
    .insert(suppliers)
    .values({
      outletId,
      name: supplierName,
      contactName: "Kontak Sintetis",
      phone: "0800-0000-0300",
      email: "supplier.wp5@example.com",
    })
    .returning({ id: suppliers.id });
  if (!supplier) throw new Error("WP5 supplier fixture failed");
  const [purchaseOrder] = await db
    .insert(purchaseOrders)
    .values({
      outletId,
      supplierId: supplier.id,
      poNumber,
      status: "received",
      orderDate: new Date(),
      total: "0.00",
      createdBy: ownerId,
    })
    .returning({ id: purchaseOrders.id });
  if (!purchaseOrder) throw new Error("WP5 purchase order fixture failed");
  for (const invoice of invoices) {
    await db.insert(supplierInvoices).values({
      outletId,
      supplierId: supplier.id,
      purchaseOrderId: purchaseOrder.id,
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: new Date(),
      dueDate: invoice.dueDate,
      total: invoice.total,
      paidAmount: invoice.paidAmount,
      status: invoice.status,
    });
  }
  return supplier.id;
}

export async function seedWp5(): Promise<Wp5Fixture> {
  const base = await seedWp3();
  const db = getDb();
  const today = jakartaDayOffset(0);
  const yesterday = jakartaDayOffset(-1);
  const range = { from: jakartaDayOffset(-10), to: today };

  const [mechanicA2] = await db
    .insert(mechanics)
    .values({
      outletId: base.outletAId,
      name: "+cmd Mekanik Dua",
      phone: "0800-0000-0104",
    })
    .returning({ id: mechanics.id });
  if (!mechanicA2) throw new Error("WP5 mechanic fixture failed");

  const [formulaPart] = await db
    .insert(parts)
    .values({
      sku: "WP5-FORM",
      name: '=HYPERLINK("http://example.com","Part")',
      unit: "pcs",
      costPrice: "10000.00",
      sellingPrice: "15000.00",
    })
    .returning({ id: parts.id });
  const [limitPart] = await db
    .insert(parts)
    .values({
      sku: "WP5-LIMIT",
      name: "Suku Cadang Batas Ekspor",
      unit: "pcs",
      costPrice: "1000.00",
      sellingPrice: "1500.00",
    })
    .returning({ id: parts.id });
  if (!formulaPart || !limitPart) throw new Error("WP5 part fixture failed");

  for (const outletId of [base.outletAId, base.outletBId]) {
    await applyStockMovement(
      outletId,
      formulaPart.id,
      "opening",
      10n * 1000n,
      "10000.00",
      null,
      instant(jakartaDayOffset(-9), 8),
      base.ownerId,
      2,
      0,
    );
  }

  // One outlet-A part is below minimum so low-stock summaries have a value.
  await db
    .update(inventoryStock)
    .set({ quantityOnHand: "1.000", minimumQuantity: "2.000" })
    .where(
      and(
        eq(inventoryStock.outletId, base.outletAId),
        eq(inventoryStock.partId, base.partFilterId),
      ),
    );
  await db
    .insert(inventoryStock)
    .values({
      outletId: base.outletBId,
      partId: base.partOilId,
      quantityOnHand: "0.000",
      minimumQuantity: "5.000",
    })
    .onConflictDoNothing();

  const fx: Wp5Fixture = {
    ...base,
    mechanicA2Id: mechanicA2.id,
    supplierAId: "",
    supplierBId: "",
    formulaPartId: formulaPart.id,
    limitPartId: limitPart.id,
    range,
    today,
    yesterday,
  };

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0001",
    createdAt: instant(jakartaDayOffset(-2)),
    lines: [
      {
        kind: "labour",
        description: "Jasa servis sintetis",
        mechanicId: base.mechanicAId,
        quantity: "2.000",
        unitPrice: "150000.00",
      },
      {
        kind: "part",
        partId: base.partOilId,
        description: "Oli sintetis",
        quantity: "2.000",
        unitPrice: "95000.00",
        unitCost: "65000.00",
      },
    ],
    payments: [
      { method: "cash", amount: "300000.00" },
      { method: "transfer", amount: "243900.00", reference: "TRF/WP5/0001" },
    ],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0002",
    createdAt: instant(jakartaDayOffset(-1)),
    lines: [
      {
        kind: "labour",
        description: "Jasa tanpa mekanik",
        mechanicId: null,
        quantity: "1.000",
        unitPrice: "200000.00",
      },
    ],
    payments: [{ method: "qris", amount: "100000.00", reference: "QRIS/WP5/0002" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0003",
    createdAt: instant(today),
    lines: [
      {
        kind: "part",
        partId: base.partFilterId,
        description: "Filter sintetis",
        quantity: "1.000",
        unitPrice: "60000.00",
        unitCost: "35000.00",
      },
    ],
    payments: [],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0004",
    createdAt: instant(jakartaDayOffset(-3)),
    lines: [
      {
        kind: "labour",
        description: "Jasa mekanik A",
        mechanicId: base.mechanicAId,
        quantity: "1.000",
        unitPrice: "250000.00",
      },
    ],
    payments: [{ method: "debit", amount: "277500.00" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0005",
    createdAt: instant(jakartaDayOffset(-4)),
    lines: [
      {
        kind: "labour",
        description: "Jasa mekanik dua",
        mechanicId: fx.mechanicA2Id,
        quantity: "1.000",
        unitPrice: "100000.00",
      },
    ],
    payments: [{ method: "credit", amount: "111000.00" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0006",
    createdAt: instant(jakartaDayOffset(-5)),
    lines: [
      {
        kind: "labour",
        description: "Jasa tanpa mekanik dua",
        mechanicId: null,
        quantity: "1.000",
        unitPrice: "50000.00",
      },
    ],
    payments: [{ method: "cash", amount: "55500.00" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0007",
    createdAt: instant(jakartaDayOffset(-6)),
    lines: [
      {
        kind: "labour",
        description: "Jasa mekanik dua lanjutan",
        mechanicId: fx.mechanicA2Id,
        quantity: "1.000",
        unitPrice: "70000.00",
      },
    ],
    payments: [{ method: "transfer", amount: "77700.00", reference: "TRF/WP5/0007" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0008",
    createdAt: instant(jakartaDayOffset(-7)),
    lines: [
      {
        kind: "labour",
        description: "Jasa mekanik A lanjutan",
        mechanicId: base.mechanicAId,
        quantity: "1.000",
        unitPrice: "80000.00",
      },
    ],
    payments: [{ method: "qris", amount: "88800.00" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0009",
    createdAt: instant(jakartaDayOffset(-8)),
    taxInclusive: true,
    lines: [
      {
        kind: "part",
        partId: base.partBrakeId,
        description: "Kampas rem sintetis",
        quantity: "1.000",
        unitPrice: "450000.00",
        unitCost: "300000.00",
      },
    ],
    payments: [{ method: "cash", amount: "450000.00" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0010",
    createdAt: instant(jakartaDayOffset(-3), 9),
    lines: [
      {
        kind: "part",
        partId: base.partOilId,
        description: "Oli dibatalkan",
        quantity: "1.000",
        unitPrice: "95000.00",
        unitCost: "65000.00",
      },
    ],
    payments: [{ method: "cash", amount: "105450.00" }],
    void: {
      voidedAt: instant(today, 11),
      voidedBy: base.adminUserId,
      reason: "@SUM(A1:A2) pembatalan sintetis",
      refundMethod: "cash",
      refundReference: " -1+1",
    },
  });

  await insertTransaction(fx, {
    outletId: base.outletAId,
    invoiceNumber: "INV/WP5/A/0011",
    createdAt: instant(jakartaDayOffset(-4), 9),
    lines: [
      {
        kind: "labour",
        description: "Jasa dibatalkan",
        mechanicId: base.mechanicAId,
        quantity: "1.000",
        unitPrice: "60000.00",
      },
    ],
    payments: [],
    void: {
      voidedAt: instant(yesterday, 15),
      voidedBy: base.adminUserId,
      reason: "Salah input data sintetis",
    },
  });

  await insertTransaction(fx, {
    outletId: base.outletBId,
    invoiceNumber: "INV/WP5/B/0001",
    createdAt: instant(jakartaDayOffset(-1)),
    lines: [
      {
        kind: "labour",
        description: "Jasa outlet B",
        mechanicId: base.mechanicBId,
        quantity: "1.000",
        unitPrice: "120000.00",
      },
      {
        kind: "part",
        partId: base.partOilId,
        description: "Oli outlet B",
        quantity: "1.000",
        unitPrice: "95000.00",
        unitCost: "65000.00",
      },
    ],
    payments: [{ method: "qris", amount: "238650.00" }],
  });

  await insertTransaction(fx, {
    outletId: base.outletBId,
    invoiceNumber: "INV/WP5/B/0002",
    createdAt: instant(today),
    lines: [
      {
        kind: "labour",
        description: "Jasa outlet B tanpa mekanik",
        mechanicId: null,
        quantity: "1.000",
        unitPrice: "90000.00",
      },
    ],
    payments: [],
  });

  await insertTransaction(fx, {
    outletId: base.outletBId,
    invoiceNumber: "INV/WP5/B/0003",
    createdAt: instant(jakartaDayOffset(-2), 9),
    lines: [
      {
        kind: "labour",
        description: "Jasa outlet B dibatalkan",
        mechanicId: base.mechanicBId,
        quantity: "1.000",
        unitPrice: "150000.00",
      },
    ],
    payments: [{ method: "transfer", amount: "166500.00" }],
    void: {
      voidedAt: instant(today, 12),
      voidedBy: base.adminUserId,
      reason: "+cmd pembatalan sintetis",
      refundMethod: "transfer",
      refundReference: "TRF/REF/WP5/B/0003",
    },
  });

  const supplierAId = await insertSupplierWithInvoices(
    base.outletAId,
    "@SUM Supplier Sintetis A",
    "PO/WP5/A/0001",
    [
      {
        invoiceNumber: "SUP/WP5/A/CURRENT",
        dueDate: jakartaDayOffset(5),
        total: "100000.00",
        paidAmount: "0.00",
        status: "unpaid",
      },
      {
        invoiceNumber: "SUP/WP5/A/1-30",
        dueDate: jakartaDayOffset(-10),
        total: "200000.00",
        paidAmount: "50000.00",
        status: "partial",
      },
      {
        invoiceNumber: "SUP/WP5/A/31-60",
        dueDate: jakartaDayOffset(-45),
        total: "300000.00",
        paidAmount: "0.00",
        status: "unpaid",
      },
      {
        invoiceNumber: "SUP/WP5/A/61-90",
        dueDate: jakartaDayOffset(-75),
        total: "400000.00",
        paidAmount: "100000.00",
        status: "partial",
      },
      {
        invoiceNumber: "SUP/WP5/A/90PLUS",
        dueDate: jakartaDayOffset(-120),
        total: "500000.00",
        paidAmount: "0.00",
        status: "unpaid",
      },
      {
        invoiceNumber: "SUP/WP5/A/PAID",
        dueDate: jakartaDayOffset(-10),
        total: "60000.00",
        paidAmount: "60000.00",
        status: "paid",
      },
      {
        invoiceNumber: "SUP/WP5/A/VOID",
        dueDate: jakartaDayOffset(-10),
        total: "70000.00",
        paidAmount: "0.00",
        status: "void",
      },
    ],
    base.ownerId,
  );

  const supplierBId = await insertSupplierWithInvoices(
    base.outletBId,
    "Supplier Sintetis B",
    "PO/WP5/B/0001",
    [
      {
        invoiceNumber: "SUP/WP5/B/CURRENT",
        dueDate: jakartaDayOffset(3),
        total: "150000.00",
        paidAmount: "0.00",
        status: "unpaid",
      },
      {
        invoiceNumber: "SUP/WP5/B/1-30",
        dueDate: jakartaDayOffset(-20),
        total: "250000.00",
        paidAmount: "50000.00",
        status: "partial",
      },
    ],
    base.ownerId,
  );

  return { ...fx, supplierAId, supplierBId };
}

export async function insertStockMovementRows(
  outletId: string,
  partId: string,
  count: number,
  createdBy: string,
): Promise<void> {
  await getDb().execute(sql`
    insert into stock_movements
      (outlet_id, part_id, type, quantity_delta, unit_cost, reference_type, reference_id, note, created_by, created_at)
    select
      ${outletId}::uuid, ${partId}::uuid, 'adjustment', '1.000', '0.00', null, null, null, ${createdBy}::uuid, now()
    from generate_series(1, ${count})
  `);
}
