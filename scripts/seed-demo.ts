import { and, eq, sql } from "drizzle-orm";
import { closeDb, getDb, type Database } from "../apps/web/src/server/db/index";
import { provisionUser } from "../apps/web/src/server/auth-users";
import {
  auditEvents,
  customers,
  documentSequences,
  goodsReceiptLines,
  goodsReceipts,
  inventoryStock,
  mechanics,
  outletMemberships,
  outlets,
  parts,
  payments,
  purchaseOrderLines,
  purchaseOrders,
  serviceTransactionItems,
  serviceTransactions,
  stockMovements,
  supplierInvoices,
  supplierPayments,
  suppliers,
  users,
  vehicles,
} from "../apps/web/src/server/db/schema";
import {
  calculatePurchaseOrderLineTotal,
  formatDocumentNumber,
  formatGoodsReceiptNumber,
  formatMoney,
  formatQuantity,
  parseMoney,
  parseQuantity,
  parseSignedQuantity,
  periodForInstant,
  roundHalfUpDiv,
} from "@workshop/domain";
import { ensureDemoServices } from "./demo-services";

if (process.env.SEED_DEMO_DATA !== "true") {
  console.error("Refusing to seed: set SEED_DEMO_DATA=true explicitly.");
  process.exit(1);
}

type IdRow = { id: string };

function requireId(row: IdRow | undefined, label: string): string {
  if (!row) throw new Error(`Seed insert failed for ${label}`);
  return row.id;
}

async function seed(): Promise<void> {
  const db = getDb();

  const [owner] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isOwner, true))
    .limit(1);
  if (!owner) {
    throw new Error("No Owner exists. Run `npm run bootstrap:owner` before seeding.");
  }

  const existing = await db
    .select({ id: outlets.id })
    .from(outlets)
    .where(eq(outlets.code, "DEMO-JKT"))
    .limit(1);
  if (existing[0]) {
    await ensureDemoServices(db);
    await ensureDemoStaff(db);
    await ensureDemoTransactions(db);
    await ensureDemoPurchasing(db);
    await ensureDemoReports(db);
    console.log("Demo data already present; staff accounts and transaction shapes ensured.");
    return;
  }

  const seededAt = new Date("2026-12-06T09:00:00+07:00");

  await db.transaction(async (tx) => {
    const [outletJakarta] = await tx
      .insert(outlets)
      .values({
        code: "DEMO-JKT",
        name: "Demo Jakarta",
        taxRate: "11.00",
        taxInclusive: false,
        receiptHeader: "Workshop POS — Demo Jakarta",
        receiptFooter: "Data demo sintetis. Terima kasih.",
      })
      .returning({ id: outlets.id });
    const [outletBandung] = await tx
      .insert(outlets)
      .values({
        code: "DEMO-BDG",
        name: "Demo Bandung",
        taxRate: "11.00",
        taxInclusive: false,
        receiptHeader: "Workshop POS — Demo Bandung",
        receiptFooter: "Data demo sintetis. Terima kasih.",
      })
      .returning({ id: outlets.id });
    const outletA = requireId(outletJakarta, "outlet Jakarta");
    const outletB = requireId(outletBandung, "outlet Bandung");

    const [customerA1] = await tx
      .insert(customers)
      .values({
        outletId: outletA,
        name: "Pelanggan Demo Jakarta 1",
        phone: "0800-0000-0001",
        normalizedPhone: "080000000001",
        email: "pelanggan.jkt1@example.com",
        address: "Jl. Demo No. 1, Jakarta",
      })
      .returning({ id: customers.id });
    const [customerA2] = await tx
      .insert(customers)
      .values({
        outletId: outletA,
        name: "Pelanggan Demo Jakarta 2",
        phone: "0800-0000-0002",
        normalizedPhone: "080000000002",
        email: "pelanggan.jkt2@example.com",
        address: "Jl. Demo No. 2, Jakarta",
      })
      .returning({ id: customers.id });
    const [customerB1] = await tx
      .insert(customers)
      .values({
        outletId: outletB,
        name: "Pelanggan Demo Bandung 1",
        phone: "0800-0000-0003",
        normalizedPhone: "080000000003",
        email: "pelanggan.bdg1@example.com",
        address: "Jl. Demo No. 3, Bandung",
      })
      .returning({ id: customers.id });
    const customerA1Id = requireId(customerA1, "customer A1");
    const customerA2Id = requireId(customerA2, "customer A2");
    const customerB1Id = requireId(customerB1, "customer B1");

    const [vehicleA1] = await tx
      .insert(vehicles)
      .values({
        outletId: outletA,
        customerId: customerA1Id,
        plateNumber: "B 9001 TST",
        normalizedPlate: "B9001TST",
        make: "Toyota",
        model: "Avanza",
        modelYear: 2019,
        color: "Silver",
        lastOdometer: 85000,
      })
      .returning({ id: vehicles.id });
    await tx
      .insert(vehicles)
      .values({
        outletId: outletA,
        customerId: customerA2Id,
        plateNumber: "B 9002 TST",
        normalizedPlate: "B9002TST",
        make: "Honda",
        model: "Brio",
        modelYear: 2021,
        color: "Merah",
        lastOdometer: 32000,
      })
      .returning({ id: vehicles.id });
    await tx
      .insert(vehicles)
      .values({
        outletId: outletB,
        customerId: customerB1Id,
        plateNumber: "D 9003 TST",
        normalizedPlate: "D9003TST",
        make: "Suzuki",
        model: "Ertiga",
        modelYear: 2020,
        color: "Putih",
        lastOdometer: 54000,
      })
      .returning({ id: vehicles.id });
    const vehicleA1Id = requireId(vehicleA1, "vehicle A1");

    const mechanicRows = await tx
      .insert(mechanics)
      .values([
        { outletId: outletA, name: "Mekanik Demo Jakarta 1", phone: "0800-0000-0101" },
        { outletId: outletA, name: "Mekanik Demo Jakarta 2", phone: "0800-0000-0102" },
        { outletId: outletB, name: "Mekanik Demo Bandung 1", phone: "0800-0000-0103" },
      ])
      .returning({ id: mechanics.id });
    const mechanicA1Id = requireId(mechanicRows[0], "mechanic A1");

    const [partOil, partFilter, partBrake] = await tx
      .insert(parts)
      .values([
        {
          sku: "OLI-001",
          name: "Oli Mesin 10W-40 1L",
          unit: "botol",
          costPrice: "65000.00",
          sellingPrice: "95000.00",
        },
        {
          sku: "FLT-001",
          name: "Filter Oli",
          unit: "pcs",
          costPrice: "35000.00",
          sellingPrice: "60000.00",
        },
        {
          sku: "BRK-001",
          name: "Kampas Rem Depan",
          unit: "set",
          costPrice: "300000.00",
          sellingPrice: "450000.00",
        },
      ])
      .returning({ id: parts.id });
    const partOilId = requireId(partOil, "part oil");
    const partFilterId = requireId(partFilter, "part filter");
    const partBrakeId = requireId(partBrake, "part brake");

    const stockRows = [
      { outletId: outletA, partId: partOilId, minimum: "5.000" },
      { outletId: outletA, partId: partFilterId, minimum: "5.000" },
      { outletId: outletA, partId: partBrakeId, minimum: "3.000" },
      { outletId: outletB, partId: partOilId, minimum: "5.000" },
      { outletId: outletB, partId: partFilterId, minimum: "5.000" },
      { outletId: outletB, partId: partBrakeId, minimum: "3.000" },
    ];
    for (const row of stockRows) {
      await tx.insert(inventoryStock).values({
        outletId: row.outletId,
        partId: row.partId,
        quantityOnHand: "10.000",
        minimumQuantity: row.minimum,
      });
      await tx.insert(stockMovements).values({
        outletId: row.outletId,
        partId: row.partId,
        type: "opening",
        quantityDelta: "10.000",
        unitCost: "0.00",
        referenceType: "seed",
        note: "Saldo awal data demo",
        createdBy: owner.id,
      });
    }

    const [supplier] = await tx
      .insert(suppliers)
      .values({
        outletId: outletA,
        name: "Pemasok Demo Nusantara",
        contactName: "Kontak Demo",
        phone: "0800-0000-0201",
        email: "pemasok.demo@example.com",
        address: "Jl. Pemasok Demo No. 1, Jakarta",
      })
      .returning({ id: suppliers.id });
    const supplierId = requireId(supplier, "supplier");

    const poTotal = parseMoney("65000.00") * 5n + parseMoney("300000.00") * 5n;
    const [purchaseOrder] = await tx
      .insert(purchaseOrders)
      .values({
        outletId: outletA,
        supplierId,
        poNumber: "PO/202612/0001",
        status: "received",
        orderDate: seededAt,
        total: `${poTotal / 100n}.00`,
        createdBy: owner.id,
        notes: "PO demo sintetis",
      })
      .returning({ id: purchaseOrders.id });
    const purchaseOrderId = requireId(purchaseOrder, "purchase order");

    const [poLineOil, poLineBrake] = await tx
      .insert(purchaseOrderLines)
      .values([
        {
          purchaseOrderId,
          partId: partOilId,
          quantityOrdered: "5.000",
          quantityReceived: "5.000",
          unitCost: "65000.00",
          lineTotal: "325000.00",
        },
        {
          purchaseOrderId,
          partId: partBrakeId,
          quantityOrdered: "5.000",
          quantityReceived: "5.000",
          unitCost: "300000.00",
          lineTotal: "1500000.00",
        },
      ])
      .returning({ id: purchaseOrderLines.id });
    const poLineOilId = requireId(poLineOil, "PO line oil");
    const poLineBrakeId = requireId(poLineBrake, "PO line brake");

    const [receipt] = await tx
      .insert(goodsReceipts)
      .values({
        outletId: outletA,
        purchaseOrderId,
        receiptNumber: "GR/202612/PO/202612/0001/01",
        receivedAt: seededAt,
        receivedBy: owner.id,
        notes: "Penerimaan demo sintetis",
      })
      .returning({ id: goodsReceipts.id });
    const receiptId = requireId(receipt, "goods receipt");
    await tx.insert(goodsReceiptLines).values([
      {
        goodsReceiptId: receiptId,
        purchaseOrderLineId: poLineOilId,
        partId: partOilId,
        quantityReceived: "5.000",
        unitCost: "65000.00",
      },
      {
        goodsReceiptId: receiptId,
        purchaseOrderLineId: poLineBrakeId,
        partId: partBrakeId,
        quantityReceived: "5.000",
        unitCost: "300000.00",
      },
    ]);

    for (const [partId, unitCost] of [
      [partOilId, "65000.00"],
      [partBrakeId, "300000.00"],
    ] as const) {
      await tx.insert(stockMovements).values({
        outletId: outletA,
        partId,
        type: "receipt",
        quantityDelta: "5.000",
        unitCost,
        referenceType: "goods_receipt",
        referenceId: receiptId,
        note: "Penerimaan PO demo",
        createdBy: owner.id,
      });
      await tx
        .update(inventoryStock)
        .set({ quantityOnHand: "15.000", updatedAt: seededAt })
        .where(
          sql`${inventoryStock.outletId} = ${outletA} AND ${inventoryStock.partId} = ${partId}`,
        );
    }

    const [supplierInvoice] = await tx
      .insert(supplierInvoices)
      .values({
        outletId: outletA,
        supplierId,
        purchaseOrderId,
        invoiceNumber: "SUP/202612/0001",
        issuedAt: seededAt,
        dueDate: "2027-01-05",
        total: "1825000.00",
        paidAmount: "912500.00",
        status: "partial",
        notes: "Tagihan demo sintetis",
      })
      .returning({ id: supplierInvoices.id });
    const supplierInvoiceId = requireId(supplierInvoice, "supplier invoice");
    const [supplierPayment] = await tx
      .insert(supplierPayments)
      .values({
        outletId: outletA,
        supplierInvoiceId,
        amount: "912500.00",
        method: "transfer",
        reference: "DEMO-TRF-0001",
        paidAt: seededAt,
        createdBy: owner.id,
      })
      .returning({ id: supplierPayments.id });
    const supplierPaymentId = requireId(supplierPayment, "supplier payment");

    const [transaction] = await tx
      .insert(serviceTransactions)
      .values({
        outletId: outletA,
        customerId: customerA1Id,
        vehicleId: vehicleA1Id,
        invoiceNumber: "INV/202612/0001",
        status: "final",
        paymentStatus: "paid",
        subtotal: "750000.00",
        discountAmount: "0.00",
        taxRate: "11.00",
        taxInclusive: false,
        taxAmount: "82500.00",
        total: "832500.00",
        odometer: 85000,
        notes: "Servis demo sintetis",
        createdBy: owner.id,
      })
      .returning({ id: serviceTransactions.id });
    const transactionId = requireId(transaction, "service transaction");

    await tx.insert(serviceTransactionItems).values([
      {
        transactionId,
        lineType: "labour",
        description: "Jasa servis berkala",
        mechanicId: mechanicA1Id,
        quantity: "2.000",
        unitPrice: "150000.00",
        unitCost: null,
        discountAmount: "0.00",
        lineTotal: "300000.00",
      },
      {
        transactionId,
        lineType: "part",
        partId: partBrakeId,
        description: "Kampas Rem Depan",
        quantity: "1.000",
        unitPrice: "450000.00",
        unitCost: "300000.00",
        discountAmount: "0.00",
        lineTotal: "450000.00",
      },
    ]);

    await tx.insert(payments).values([
      {
        outletId: outletA,
        transactionId,
        method: "cash",
        amount: "500000.00",
        tenderedAmount: "600000.00",
        changeAmount: "100000.00",
        paidAt: seededAt,
        createdBy: owner.id,
      },
      {
        outletId: outletA,
        transactionId,
        method: "transfer",
        amount: "332500.00",
        reference: "DEMO-TRF-0002",
        paidAt: seededAt,
        createdBy: owner.id,
      },
    ]);

    await tx.insert(stockMovements).values({
      outletId: outletA,
      partId: partBrakeId,
      type: "sale",
      quantityDelta: "-1.000",
      unitCost: "300000.00",
      referenceType: "service_transaction",
      referenceId: transactionId,
      note: "Penjualan data demo",
      createdBy: owner.id,
    });
    await tx
      .update(inventoryStock)
      .set({ quantityOnHand: "14.000", updatedAt: seededAt })
      .where(
        sql`${inventoryStock.outletId} = ${outletA} AND ${inventoryStock.partId} = ${partBrakeId}`,
      );

    await tx.insert(documentSequences).values([
      {
        outletId: outletA,
        docType: "service_invoice",
        period: "202612",
        lastNumber: 1,
      },
      {
        outletId: outletA,
        docType: "purchase_order",
        period: "202612",
        lastNumber: 1,
      },
    ]);

    await tx.insert(auditEvents).values([
      {
        outletId: outletA,
        actorUserId: owner.id,
        action: "supplier_invoice.create",
        entityType: "supplier_invoice",
        entityId: supplierInvoiceId,
        metadata: {
          supplierInvoiceId,
          invoiceNumber: "SUP/202612/0001",
          supplierId,
          purchaseOrderId,
          total: "1825000.00",
          dueDate: "2027-01-05",
        },
      },
      {
        outletId: outletA,
        actorUserId: owner.id,
        action: "supplier_payment.record",
        entityType: "supplier_payment",
        entityId: supplierPaymentId,
        metadata: {
          supplierPaymentId,
          supplierInvoiceId,
          supplierId,
          method: "transfer",
          amount: "912500.00",
        },
      },
      {
        outletId: outletA,
        actorUserId: owner.id,
        action: "transaction.create",
        entityType: "service_transaction",
        entityId: transactionId,
        metadata: { synthetic: true },
      },
    ]);
  });

  await ensureDemoServices(db);
  await ensureDemoStaff(db);
  await ensureDemoTransactions(db);
  await ensureDemoPurchasing(db);
  await ensureDemoReports(db);

  const [counts] = await db
    .select({
      outlets: sql<number>`(select count(*)::int from outlets)`,
      customers: sql<number>`(select count(*)::int from customers)`,
      vehicles: sql<number>`(select count(*)::int from vehicles)`,
      parts: sql<number>`(select count(*)::int from parts)`,
      services: sql<number>`(select count(*)::int from service_catalogue)`,
      transactions: sql<number>`(select count(*)::int from service_transactions)`,
      payments: sql<number>`(select count(*)::int from payments)`,
    })
    .from(outlets)
    .limit(1);

  console.log("Demo data seeded:", counts);
}

type DemoItem =
  | {
      kind: "labour";
      description: string;
      mechanicId: string;
      quantity: string;
      unitPrice: string;
      lineTotal: string;
    }
  | {
      kind: "part";
      partId: string;
      description: string;
      unitCost: string;
      quantity: string;
      unitPrice: string;
      lineTotal: string;
    };

type DemoPayment = {
  method: "cash" | "transfer" | "qris" | "debit" | "credit";
  amount: string;
  tenderedAmount?: string;
  changeAmount?: string;
  reference?: string;
};

type DemoTransaction = {
  invoiceNumber: string;
  status: "final" | "void";
  paymentStatus: "unpaid" | "partial" | "paid";
  subtotal: string;
  taxAmount: string;
  total: string;
  odometer: number;
  notes: string;
  items: DemoItem[];
  payments: DemoPayment[];
  void?: { reason: string; refundMethod: "cash" | "transfer"; refundReference: string };
};

async function ensureDemoTransactions(db: Database): Promise<void> {
  const [outlet] = await db
    .select({ id: outlets.id })
    .from(outlets)
    .where(eq(outlets.code, "DEMO-JKT"))
    .limit(1);
  if (!outlet) return;

  const [customer] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.outletId, outlet.id), eq(customers.normalizedPhone, "080000000001")))
    .limit(1);
  const [vehicle] = await db
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(and(eq(vehicles.outletId, outlet.id), eq(vehicles.normalizedPlate, "B9001TST")))
    .limit(1);
  const [mechanic] = await db
    .select({ id: mechanics.id })
    .from(mechanics)
    .where(and(eq(mechanics.outletId, outlet.id), eq(mechanics.name, "Mekanik Demo Jakarta 1")))
    .limit(1);
  const partRows = await db
    .select({ id: parts.id, sku: parts.sku, name: parts.name })
    .from(parts)
    .where(sql`${parts.sku} IN ('OLI-001','FLT-001','BRK-001')`);
  const partBySku = new Map(partRows.map((row) => [row.sku, row]));
  const oil = partBySku.get("OLI-001");
  const filter = partBySku.get("FLT-001");
  const brake = partBySku.get("BRK-001");
  const [owner] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isOwner, true))
    .limit(1);
  if (!customer || !vehicle || !mechanic || !oil || !filter || !brake || !owner) return;

  const seededAt = new Date("2026-12-06T10:00:00+07:00");
  const specs: DemoTransaction[] = [
    {
      invoiceNumber: "INV/202612/0002",
      status: "final",
      paymentStatus: "unpaid",
      subtotal: "150000.00",
      taxAmount: "16500.00",
      total: "166500.00",
      odometer: 85100,
      notes: "Servis tenaga kerja demo sintetis",
      items: [
        {
          kind: "labour",
          description: "Jasa servis ringan",
          mechanicId: mechanic.id,
          quantity: "1.000",
          unitPrice: "150000.00",
          lineTotal: "150000.00",
        },
      ],
      payments: [],
    },
    {
      invoiceNumber: "INV/202612/0003",
      status: "final",
      paymentStatus: "partial",
      subtotal: "190000.00",
      taxAmount: "20900.00",
      total: "210900.00",
      odometer: 85200,
      notes: "Penjualan sparepart demo sintetis",
      items: [
        {
          kind: "part",
          partId: oil.id,
          description: oil.name,
          unitCost: "65000.00",
          quantity: "2.000",
          unitPrice: "95000.00",
          lineTotal: "190000.00",
        },
      ],
      payments: [{ method: "transfer", amount: "100000.00", reference: "DEMO-TRF-0003" }],
    },
    {
      invoiceNumber: "INV/202612/0004",
      status: "final",
      paymentStatus: "paid",
      subtotal: "360000.00",
      taxAmount: "39600.00",
      total: "399600.00",
      odometer: 85300,
      notes: "Servis campuran demo sintetis",
      items: [
        {
          kind: "labour",
          description: "Jasa servis berkala",
          mechanicId: mechanic.id,
          quantity: "2.000",
          unitPrice: "150000.00",
          lineTotal: "300000.00",
        },
        {
          kind: "part",
          partId: filter.id,
          description: filter.name,
          unitCost: "35000.00",
          quantity: "1.000",
          unitPrice: "60000.00",
          lineTotal: "60000.00",
        },
      ],
      payments: [
        {
          method: "cash",
          amount: "200000.00",
          tenderedAmount: "250000.00",
          changeAmount: "50000.00",
        },
        { method: "transfer", amount: "199600.00", reference: "DEMO-TRF-0004" },
      ],
    },
    {
      invoiceNumber: "INV/202612/0005",
      status: "void",
      paymentStatus: "partial",
      subtotal: "450000.00",
      taxAmount: "49500.00",
      total: "499500.00",
      odometer: 85400,
      notes: "Contoh pembatalan demo sintetis",
      items: [
        {
          kind: "part",
          partId: brake.id,
          description: brake.name,
          unitCost: "300000.00",
          quantity: "1.000",
          unitPrice: "450000.00",
          lineTotal: "450000.00",
        },
      ],
      payments: [
        {
          method: "cash",
          amount: "100000.00",
          tenderedAmount: "100000.00",
          changeAmount: "0.00",
        },
      ],
      void: {
        reason: "Salah input data demo sintetis",
        refundMethod: "cash",
        refundReference: "DEMO-REF-0005",
      },
    },
  ];

  for (const spec of specs) {
    const [existing] = await db
      .select({ id: serviceTransactions.id })
      .from(serviceTransactions)
      .where(
        and(
          eq(serviceTransactions.outletId, outlet.id),
          eq(serviceTransactions.invoiceNumber, spec.invoiceNumber),
        ),
      )
      .limit(1);
    if (existing) continue;

    await db.transaction(async (tx) => {
      const [transaction] = await tx
        .insert(serviceTransactions)
        .values({
          outletId: outlet.id,
          customerId: customer.id,
          vehicleId: vehicle.id,
          invoiceNumber: spec.invoiceNumber,
          status: spec.status,
          paymentStatus: spec.paymentStatus,
          subtotal: spec.subtotal,
          discountAmount: "0.00",
          taxRate: "11.00",
          taxInclusive: false,
          taxAmount: spec.taxAmount,
          total: spec.total,
          odometer: spec.odometer,
          notes: spec.notes,
          voidedAt: spec.void ? seededAt : null,
          voidedBy: spec.void ? owner.id : null,
          voidReason: spec.void?.reason ?? null,
          refundMethod: spec.void?.refundMethod ?? null,
          refundReference: spec.void?.refundReference ?? null,
          createdBy: owner.id,
        })
        .returning({ id: serviceTransactions.id });
      if (!transaction) throw new Error(`Seed transaction failed: ${spec.invoiceNumber}`);

      await tx.insert(serviceTransactionItems).values(
        spec.items.map((item) =>
          item.kind === "labour"
            ? {
                transactionId: transaction.id,
                lineType: "labour" as const,
                partId: null,
                description: item.description,
                mechanicId: item.mechanicId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                unitCost: null,
                discountAmount: "0.00",
                lineTotal: item.lineTotal,
              }
            : {
                transactionId: transaction.id,
                lineType: "part" as const,
                partId: item.partId,
                description: item.description,
                mechanicId: null,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                unitCost: item.unitCost,
                discountAmount: "0.00",
                lineTotal: item.lineTotal,
              },
        ),
      );

      for (const payment of spec.payments) {
        const [paymentRow] = await tx
          .insert(payments)
          .values({
            outletId: outlet.id,
            transactionId: transaction.id,
            method: payment.method,
            amount: payment.amount,
            tenderedAmount: payment.tenderedAmount ?? null,
            changeAmount: payment.changeAmount ?? null,
            reference: payment.reference ?? null,
            paidAt: seededAt,
            createdBy: owner.id,
            voidedAt: spec.void ? seededAt : null,
            voidedBy: spec.void ? owner.id : null,
          })
          .returning({ id: payments.id });
        if (!paymentRow) throw new Error("Seed payment failed");
        await tx.insert(auditEvents).values({
          outletId: outlet.id,
          actorUserId: owner.id,
          action: "payment.record",
          entityType: "payment",
          entityId: paymentRow.id,
          metadata: {
            paymentId: paymentRow.id,
            method: payment.method,
            amount: payment.amount,
          },
        });
      }

      for (const item of spec.items) {
        if (item.kind !== "part") continue;
        const quantity = parseQuantity(item.quantity);
        const deltas = spec.void
          ? [
              { type: "sale" as const, delta: -quantity },
              { type: "void" as const, delta: quantity },
            ]
          : [{ type: "sale" as const, delta: -quantity }];
        for (const movement of deltas) {
          await tx
            .insert(inventoryStock)
            .values({
              outletId: outlet.id,
              partId: item.partId,
              quantityOnHand: "0",
              minimumQuantity: "0",
            })
            .onConflictDoNothing();
          const [stock] = await tx
            .select({ id: inventoryStock.id, quantityOnHand: inventoryStock.quantityOnHand })
            .from(inventoryStock)
            .where(
              and(eq(inventoryStock.outletId, outlet.id), eq(inventoryStock.partId, item.partId)),
            )
            .for("update")
            .limit(1);
          if (!stock) throw new Error("Seed stock row missing");
          const next = parseQuantity(stock.quantityOnHand) + movement.delta;
          await tx
            .update(inventoryStock)
            .set({ quantityOnHand: formatQuantity(next), updatedAt: seededAt })
            .where(eq(inventoryStock.id, stock.id));
          await tx.insert(stockMovements).values({
            outletId: outlet.id,
            partId: item.partId,
            type: movement.type,
            quantityDelta: formatQuantity(movement.delta),
            unitCost: item.unitCost,
            referenceType: "service_transaction",
            referenceId: transaction.id,
            note: null,
            createdBy: owner.id,
          });
        }
      }

      await tx.insert(auditEvents).values({
        outletId: outlet.id,
        actorUserId: owner.id,
        action: "transaction.create",
        entityType: "service_transaction",
        entityId: transaction.id,
        metadata: {
          invoiceNumber: spec.invoiceNumber,
          itemCount: spec.items.length,
          labourLineCount: spec.items.filter((item) => item.kind === "labour").length,
          partLineCount: spec.items.filter((item) => item.kind === "part").length,
          subtotal: spec.subtotal,
          discountAmount: "0.00",
          taxAmount: spec.taxAmount,
          total: spec.total,
          synthetic: true,
        },
      });

      if (spec.void) {
        await tx.insert(auditEvents).values({
          outletId: outlet.id,
          actorUserId: owner.id,
          action: "transaction.void",
          entityType: "service_transaction",
          entityId: transaction.id,
          metadata: {
            paymentCount: spec.payments.length,
            refundedAmount: formatMoney(
              spec.payments.reduce((sum, payment) => sum + parseMoney(payment.amount), 0n),
            ),
            refundMethod: spec.void.refundMethod,
            partLineCount: spec.items.filter((item) => item.kind === "part").length,
            stockRestoredCount: spec.items.filter((item) => item.kind === "part").length,
            synthetic: true,
          },
        });
      }
    });
  }

  await db
    .update(documentSequences)
    .set({ lastNumber: sql`greatest(${documentSequences.lastNumber}, 5)` })
    .where(
      and(
        eq(documentSequences.outletId, outlet.id),
        eq(documentSequences.docType, "service_invoice"),
        eq(documentSequences.period, "202612"),
      ),
    );
  await db
    .update(vehicles)
    .set({ lastOdometer: 85400, updatedAt: seededAt })
    .where(and(eq(vehicles.id, vehicle.id), sql`${vehicles.lastOdometer} < 85400`));
}

async function ensureDemoPurchasing(db: Database): Promise<void> {
  const [outlet] = await db
    .select({ id: outlets.id })
    .from(outlets)
    .where(eq(outlets.code, "DEMO-JKT"))
    .limit(1);
  if (!outlet) return;

  const [alreadySeeded] = await db
    .select({ id: supplierInvoices.id })
    .from(supplierInvoices)
    .where(eq(supplierInvoices.invoiceNumber, "SUP/INV/DEMO/001"))
    .limit(1);
  if (alreadySeeded) return;

  const [existingSupplier] = await db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(eq(suppliers.outletId, outlet.id))
    .limit(1);

  const [owner] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isOwner, true))
    .limit(1);
  if (!owner) return;

  const partRows = await db
    .select({ id: parts.id, sku: parts.sku })
    .from(parts)
    .where(sql`${parts.sku} IN ('OLI-001','FLT-001','BRK-001')`);
  const partBySku = new Map(partRows.map((row) => [row.sku, row.id]));
  const oil = partBySku.get("OLI-001");
  const filter = partBySku.get("FLT-001");
  const brake = partBySku.get("BRK-001");
  if (!oil || !filter || !brake) return;

  const seededAt = new Date("2026-12-06T09:00:00+07:00");
  const period = periodForInstant(seededAt);
  const today = jakartaDayOffset(0);
  const issuedAt = new Date(`${today}T00:00:00+07:00`);

  const specs = [
    {
      lines: [
        { partId: oil, quantityOrdered: "10.000", unitCost: "65000.00", received: "4.000" },
        { partId: filter, quantityOrdered: "5.000", unitCost: "35000.00", received: "2.000" },
      ],
      invoiceNumber: "SUP/INV/DEMO/001",
      dueOffsetDays: 30,
      paidAmount: "200000.00",
    },
    {
      lines: [
        { partId: brake, quantityOrdered: "4.000", unitCost: "300000.00", received: "4.000" },
      ],
      invoiceNumber: "SUP/INV/DEMO/002",
      dueOffsetDays: -20,
      paidAmount: null,
    },
    {
      lines: [
        { partId: filter, quantityOrdered: "10.000", unitCost: "35000.00", received: "10.000" },
      ],
      invoiceNumber: "SUP/INV/DEMO/003",
      dueOffsetDays: -120,
      paidAmount: null,
    },
  ];

  await db.transaction(async (tx) => {
    let supplierId = existingSupplier?.id;
    if (!supplierId) {
      const [createdSupplier] = await tx
        .insert(suppliers)
        .values({
          outletId: outlet.id,
          name: "Pemasok Demo Nusantara",
          contactName: "Kontak Demo",
          phone: "+62 812 0000 0999",
          email: "pemasok.demo@example.com",
          address: "Jl. Pemasok Demo No. 1",
          notes: "Data demo sintetis",
        })
        .returning({ id: suppliers.id });
      if (!createdSupplier) throw new Error("Seed supplier failed");
      supplierId = createdSupplier.id;
    }

    await tx
      .insert(documentSequences)
      .values({ outletId: outlet.id, docType: "purchase_order", period, lastNumber: 0 })
      .onConflictDoNothing();
    const [sequence] = await tx
      .select({ id: documentSequences.id, lastNumber: documentSequences.lastNumber })
      .from(documentSequences)
      .where(
        and(
          eq(documentSequences.outletId, outlet.id),
          eq(documentSequences.docType, "purchase_order"),
          eq(documentSequences.period, period),
        ),
      )
      .for("update")
      .limit(1);
    if (!sequence) throw new Error("Seed purchase order sequence missing");

    const auditRows: (typeof auditEvents.$inferInsert)[] = [];

    let nextNumber = sequence.lastNumber;
    for (const [index, spec] of specs.entries()) {
      nextNumber += 1;
      const poNumber = formatDocumentNumber({
        prefix: "PO",
        period,
        sequence: nextNumber,
        width: 4,
      });
      const total = spec.lines.reduce(
        (sum, line) =>
          sum + parseMoney(calculatePurchaseOrderLineTotal(line.quantityOrdered, line.unitCost)),
        0n,
      );
      const [purchaseOrder] = await tx
        .insert(purchaseOrders)
        .values({
          outletId: outlet.id,
          supplierId: supplierId,
          poNumber,
          status: spec.lines.every((line) => line.received === line.quantityOrdered)
            ? "received"
            : "partially_received",
          orderDate: seededAt,
          total: formatMoney(total),
          notes: "PO demo sintetis",
          createdBy: owner.id,
        })
        .returning({ id: purchaseOrders.id });
      if (!purchaseOrder) throw new Error("Seed purchase order failed");

      const lineRows = await tx
        .insert(purchaseOrderLines)
        .values(
          spec.lines.map((line) => ({
            purchaseOrderId: purchaseOrder.id,
            partId: line.partId,
            quantityOrdered: line.quantityOrdered,
            quantityReceived: line.received,
            unitCost: line.unitCost,
            lineTotal: calculatePurchaseOrderLineTotal(line.quantityOrdered, line.unitCost),
          })),
        )
        .returning({ id: purchaseOrderLines.id, partId: purchaseOrderLines.partId });

      const receiptNumber = formatGoodsReceiptNumber({
        period,
        purchaseOrderNumber: poNumber,
        sequence: 1,
      });
      const [receipt] = await tx
        .insert(goodsReceipts)
        .values({
          outletId: outlet.id,
          purchaseOrderId: purchaseOrder.id,
          receiptNumber,
          receivedAt: seededAt,
          receivedBy: owner.id,
          notes: "Penerimaan demo sintetis",
        })
        .returning({ id: goodsReceipts.id });
      if (!receipt) throw new Error("Seed goods receipt failed");

      await tx.insert(goodsReceiptLines).values(
        lineRows.map((line) => {
          const specLine = spec.lines.find((candidate) => candidate.partId === line.partId);
          if (!specLine) throw new Error("Seed receipt line mismatch");
          return {
            goodsReceiptId: receipt.id,
            purchaseOrderLineId: line.id,
            partId: line.partId,
            quantityReceived: specLine.received,
            unitCost: specLine.unitCost,
          };
        }),
      );

      for (const line of [...spec.lines].sort((left, right) =>
        left.partId.localeCompare(right.partId),
      )) {
        await tx
          .insert(inventoryStock)
          .values({
            outletId: outlet.id,
            partId: line.partId,
            quantityOnHand: "0",
            minimumQuantity: "0",
          })
          .onConflictDoNothing();
        const [stock] = await tx
          .select({ id: inventoryStock.id, quantityOnHand: inventoryStock.quantityOnHand })
          .from(inventoryStock)
          .where(
            and(eq(inventoryStock.outletId, outlet.id), eq(inventoryStock.partId, line.partId)),
          )
          .for("update")
          .limit(1);
        if (!stock) throw new Error("Seed stock row missing");
        const next = parseQuantity(stock.quantityOnHand) + parseQuantity(line.received);
        await tx
          .update(inventoryStock)
          .set({ quantityOnHand: formatQuantity(next), updatedAt: seededAt })
          .where(eq(inventoryStock.id, stock.id));
        await tx.insert(stockMovements).values({
          outletId: outlet.id,
          partId: line.partId,
          type: "receipt",
          quantityDelta: line.received,
          unitCost: line.unitCost,
          referenceType: "goods_receipt",
          referenceId: receipt.id,
          note: null,
          createdBy: owner.id,
        });
      }

      auditRows.push(
        {
          outletId: outlet.id,
          actorUserId: owner.id,
          action: "purchase_order.create",
          entityType: "purchase_order",
          entityId: purchaseOrder.id,
          metadata: {
            purchaseOrderId: purchaseOrder.id,
            poNumber,
            supplierId: supplierId,
            lineCount: spec.lines.length,
            total: formatMoney(total),
          },
        },
        {
          outletId: outlet.id,
          actorUserId: owner.id,
          action: "goods_receipt.create",
          entityType: "goods_receipt",
          entityId: receipt.id,
          metadata: {
            goodsReceiptId: receipt.id,
            receiptNumber,
            purchaseOrderId: purchaseOrder.id,
            lineCount: spec.lines.length,
          },
        },
      );

      const dueDate = jakartaDayOffset(spec.dueOffsetDays);
      const [invoice] = await tx
        .insert(supplierInvoices)
        .values({
          outletId: outlet.id,
          supplierId: supplierId,
          purchaseOrderId: purchaseOrder.id,
          invoiceNumber: spec.invoiceNumber,
          issuedAt,
          dueDate,
          total: formatMoney(total),
          paidAmount: spec.paidAmount ?? "0.00",
          status:
            spec.paidAmount === null
              ? "unpaid"
              : parseMoney(spec.paidAmount) >= total
                ? "paid"
                : "partial",
          notes: "Utang demo sintetis",
        })
        .returning({ id: supplierInvoices.id });
      if (!invoice) throw new Error("Seed supplier invoice failed");

      auditRows.push({
        outletId: outlet.id,
        actorUserId: owner.id,
        action: "supplier_invoice.create",
        entityType: "supplier_invoice",
        entityId: invoice.id,
        metadata: {
          supplierInvoiceId: invoice.id,
          invoiceNumber: spec.invoiceNumber,
          supplierId: supplierId,
          purchaseOrderId: purchaseOrder.id,
          total: formatMoney(total),
          dueDate,
        },
      });

      if (spec.paidAmount !== null) {
        const [payment] = await tx
          .insert(supplierPayments)
          .values({
            outletId: outlet.id,
            supplierInvoiceId: invoice.id,
            amount: spec.paidAmount,
            method: "transfer",
            reference: `DEMO-SUP-TRF-${String(index + 1).padStart(3, "0")}`,
            paidAt: seededAt,
            createdBy: owner.id,
          })
          .returning({ id: supplierPayments.id });
        if (!payment) throw new Error("Seed supplier payment failed");
        auditRows.push({
          outletId: outlet.id,
          actorUserId: owner.id,
          action: "supplier_payment.record",
          entityType: "supplier_payment",
          entityId: payment.id,
          metadata: {
            supplierPaymentId: payment.id,
            supplierInvoiceId: invoice.id,
            supplierId: supplierId,
            method: "transfer",
            amount: spec.paidAmount,
          },
        });
      }
    }

    await tx
      .update(documentSequences)
      .set({ lastNumber: nextNumber, updatedAt: seededAt })
      .where(eq(documentSequences.id, sequence.id));
    await tx.insert(auditEvents).values(auditRows);
  });
}

const DEMO_REPORT_METHODS = ["cash", "transfer", "qris", "debit", "credit"] as const;

type DemoReportOutlet = { id: string; code: string; name: string };
type DemoReportMechanic = { id: string; name: string };

async function ensureDemoCustomerVehicle(
  db: Database,
  outlet: DemoReportOutlet,
): Promise<{ customerId: string; vehicleId: string }> {
  const [existingCustomer] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.outletId, outlet.id))
    .limit(1);
  if (existingCustomer) {
    const [existingVehicle] = await db
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(and(eq(vehicles.outletId, outlet.id), eq(vehicles.customerId, existingCustomer.id)))
      .limit(1);
    if (existingVehicle) {
      return { customerId: existingCustomer.id, vehicleId: existingVehicle.id };
    }
    const [vehicle] = await db
      .insert(vehicles)
      .values({
        outletId: outlet.id,
        customerId: existingCustomer.id,
        plateNumber: `B 99${outlet.code === "DEMO-JKT" ? "01" : "02"} DEMO`,
        normalizedPlate: `B99${outlet.code === "DEMO-JKT" ? "01" : "02"}DEMO`,
        make: "Toyota",
        model: "Avanza",
        modelYear: 2020,
        color: "Silver",
      })
      .returning({ id: vehicles.id });
    if (!vehicle) throw new Error(`Seed vehicle failed for ${outlet.code}`);
    return { customerId: existingCustomer.id, vehicleId: vehicle.id };
  }

  const suffix = outlet.code === "DEMO-JKT" ? "01" : "02";
  const [customer] = await db
    .insert(customers)
    .values({
      outletId: outlet.id,
      name: `Pelanggan Demo Laporan ${suffix}`,
      phone: `0800-0000-09${suffix}`,
      normalizedPhone: `0800000009${suffix}`,
      email: `laporan.${suffix}@example.com`,
      address: `Jl. Laporan Demo No. ${suffix}`,
    })
    .returning({ id: customers.id });
  if (!customer) throw new Error(`Seed customer failed for ${outlet.code}`);
  const [vehicle] = await db
    .insert(vehicles)
    .values({
      outletId: outlet.id,
      customerId: customer.id,
      plateNumber: `B 99${suffix} DEMO`,
      normalizedPlate: `B99${suffix}DEMO`,
      make: "Toyota",
      model: "Avanza",
      modelYear: 2020,
      color: "Silver",
    })
    .returning({ id: vehicles.id });
  if (!vehicle) throw new Error(`Seed vehicle failed for ${outlet.code}`);
  return { customerId: customer.id, vehicleId: vehicle.id };
}

async function ensureDemoMechanics(
  db: Database,
  outlet: DemoReportOutlet,
): Promise<DemoReportMechanic[]> {
  const existing = await db
    .select({ id: mechanics.id, name: mechanics.name })
    .from(mechanics)
    .where(eq(mechanics.outletId, outlet.id))
    .orderBy(mechanics.name)
    .limit(2);
  const result = [...existing];
  for (let index = result.length + 1; index <= 2; index += 1) {
    const [row] = await db
      .insert(mechanics)
      .values({
        outletId: outlet.id,
        name: `Mekanik Demo Laporan ${outlet.code === "DEMO-JKT" ? "J" : "B"}${index}`,
        phone: `0800-0000-09${outlet.code === "DEMO-JKT" ? "1" : "2"}${index}`,
      })
      .returning({ id: mechanics.id, name: mechanics.name });
    if (!row) throw new Error(`Seed mechanic failed for ${outlet.code}`);
    result.push(row);
  }
  return result;
}

async function applyDemoLedgerMovement(
  db: Database,
  input: {
    outletId: string;
    partId: string;
    type: "opening" | "sale" | "void" | "receipt" | "adjustment" | "transfer";
    delta: string;
    unitCost: string;
    referenceType: string | null;
    referenceId: string | null;
    createdAt: Date;
    createdBy: string;
    note: string;
  },
): Promise<void> {
  await db
    .insert(inventoryStock)
    .values({
      outletId: input.outletId,
      partId: input.partId,
      quantityOnHand: "0",
      minimumQuantity: "5",
    })
    .onConflictDoNothing();
  const [stock] = await db
    .select({ id: inventoryStock.id, quantityOnHand: inventoryStock.quantityOnHand })
    .from(inventoryStock)
    .where(
      and(eq(inventoryStock.outletId, input.outletId), eq(inventoryStock.partId, input.partId)),
    )
    .limit(1);
  if (!stock) throw new Error("Seed stock row missing");
  await db
    .update(inventoryStock)
    .set({
      quantityOnHand: formatQuantity(
        parseSignedQuantity(stock.quantityOnHand) + parseSignedQuantity(input.delta),
      ),
      updatedAt: input.createdAt,
    })
    .where(eq(inventoryStock.id, stock.id));
  await db.insert(stockMovements).values({
    outletId: input.outletId,
    partId: input.partId,
    type: input.type,
    quantityDelta: input.delta,
    unitCost: input.unitCost,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    note: input.note,
    createdBy: input.createdBy,
    createdAt: input.createdAt,
  });
}

async function ensureDemoStockShapes(
  db: Database,
  outletId: string,
  partId: string,
  ownerId: string,
  seededAt: Date,
): Promise<void> {
  const [stock] = await db
    .select({ id: inventoryStock.id })
    .from(inventoryStock)
    .where(and(eq(inventoryStock.outletId, outletId), eq(inventoryStock.partId, partId)))
    .limit(1);
  if (!stock) {
    await applyDemoLedgerMovement(db, {
      outletId,
      partId,
      type: "opening",
      delta: "10.000",
      unitCost: "0.00",
      referenceType: "seed",
      referenceId: null,
      createdAt: seededAt,
      createdBy: ownerId,
      note: "Saldo awal laporan demo",
    });
  }
  const shapes: {
    type: "receipt" | "adjustment";
    delta: string;
    unitCost: string;
  }[] = [
    { type: "receipt", delta: "5.000", unitCost: "65000.00" },
    { type: "adjustment", delta: "1.000", unitCost: "0.00" },
  ];
  for (const shape of shapes) {
    const [existing] = await db
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.outletId, outletId),
          eq(stockMovements.partId, partId),
          eq(stockMovements.type, shape.type),
        ),
      )
      .limit(1);
    if (existing) continue;
    await applyDemoLedgerMovement(db, {
      outletId,
      partId,
      type: shape.type,
      delta: shape.delta,
      unitCost: shape.unitCost,
      referenceType: "seed",
      referenceId: null,
      createdAt: seededAt,
      createdBy: ownerId,
      note: "Bentuk pergerakan stok demo",
    });
  }
}

type DemoReportLine =
  | {
      lineType: "labour";
      description: string;
      mechanicId: string | null;
      quantity: string;
      unitPrice: string;
    }
  | {
      lineType: "part";
      partId: string;
      description: string;
      quantity: string;
      unitPrice: string;
      unitCost: string;
    };

async function insertDemoReportTransaction(
  db: Database,
  input: {
    outletId: string;
    customerId: string;
    vehicleId: string;
    invoiceNumber: string;
    createdAt: Date;
    lines: DemoReportLine[];
    method: (typeof DEMO_REPORT_METHODS)[number];
    plan: "paid" | "partial" | "unpaid";
    ownerId: string;
    void?: {
      voidedAt: Date;
      reason: string;
      refundMethod: (typeof DEMO_REPORT_METHODS)[number];
      refundReference: string;
    };
  },
): Promise<boolean> {
  const [existing] = await db
    .select({ id: serviceTransactions.id })
    .from(serviceTransactions)
    .where(
      and(
        eq(serviceTransactions.outletId, input.outletId),
        eq(serviceTransactions.invoiceNumber, input.invoiceNumber),
      ),
    )
    .limit(1);
  if (existing) return false;

  const lineTotals = input.lines.map((line) =>
    roundHalfUpDiv(parseQuantity(line.quantity) * parseMoney(line.unitPrice), 1000n),
  );
  const subtotal = lineTotals.reduce((sum, value) => sum + value, 0n);
  const tax = roundHalfUpDiv(subtotal * 1100n, 10000n);
  const total = subtotal + tax;
  const paid =
    input.plan === "paid" ? total : input.plan === "partial" ? roundHalfUpDiv(total, 2n) : 0n;
  const paymentStatus = paid === 0n ? "unpaid" : paid >= total ? "paid" : "partial";

  await db.transaction(async (tx) => {
    const [transaction] = await tx
      .insert(serviceTransactions)
      .values({
        outletId: input.outletId,
        customerId: input.customerId,
        vehicleId: input.vehicleId,
        invoiceNumber: input.invoiceNumber,
        status: input.void ? "void" : "final",
        paymentStatus,
        subtotal: formatMoney(subtotal),
        discountAmount: "0.00",
        taxRate: "11.00",
        taxInclusive: false,
        taxAmount: formatMoney(tax),
        total: formatMoney(total),
        notes: "Data demo sintetis laporan",
        createdAt: input.createdAt,
        voidedAt: input.void?.voidedAt ?? null,
        voidedBy: input.void ? input.ownerId : null,
        voidReason: input.void?.reason ?? null,
        refundMethod: input.void && paid > 0n ? input.void.refundMethod : null,
        refundReference: input.void && paid > 0n ? input.void.refundReference : null,
        createdBy: input.ownerId,
      })
      .returning({ id: serviceTransactions.id });
    if (!transaction) throw new Error(`Seed report transaction failed: ${input.invoiceNumber}`);

    await tx.insert(serviceTransactionItems).values(
      input.lines.map((line, index) =>
        line.lineType === "labour"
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

    if (paid > 0n) {
      await tx.insert(payments).values({
        outletId: input.outletId,
        transactionId: transaction.id,
        method: input.method,
        amount: formatMoney(paid),
        paidAt: input.createdAt,
        createdAt: input.createdAt,
        createdBy: input.ownerId,
        voidedAt: input.void?.voidedAt ?? null,
        voidedBy: input.void ? input.ownerId : null,
      });
    }

    for (const line of input.lines) {
      if (line.lineType !== "part") continue;
      const quantity = parseQuantity(line.quantity);
      await applyDemoLedgerMovement(tx, {
        outletId: input.outletId,
        partId: line.partId,
        type: "sale",
        delta: formatQuantity(-quantity),
        unitCost: line.unitCost,
        referenceType: "service_transaction",
        referenceId: transaction.id,
        createdAt: input.createdAt,
        createdBy: input.ownerId,
        note: "Penjualan demo laporan",
      });
      if (input.void) {
        await applyDemoLedgerMovement(tx, {
          outletId: input.outletId,
          partId: line.partId,
          type: "void",
          delta: formatQuantity(quantity),
          unitCost: line.unitCost,
          referenceType: "service_transaction",
          referenceId: transaction.id,
          createdAt: input.void.voidedAt,
          createdBy: input.ownerId,
          note: "Pembatalan demo laporan",
        });
      }
    }
  });
  return true;
}

async function ensureDemoReportPayables(
  db: Database,
  outlet: DemoReportOutlet,
  ownerId: string,
): Promise<void> {
  let [supplier] = await db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(eq(suppliers.outletId, outlet.id))
    .limit(1);
  if (!supplier) {
    const [created] = await db
      .insert(suppliers)
      .values({
        outletId: outlet.id,
        name: `Pemasok Demo Laporan ${outlet.code}`,
        contactName: "Kontak Demo",
        phone: "0800-0000-0399",
        email: "pemasok.laporan@example.com",
      })
      .returning({ id: suppliers.id });
    if (!created) throw new Error(`Seed supplier failed for ${outlet.code}`);
    supplier = created;
  }

  const poNumber = `PO/DEMO/${outlet.code}/REPORTS`;
  let [purchaseOrder] = await db
    .select({ id: purchaseOrders.id })
    .from(purchaseOrders)
    .where(and(eq(purchaseOrders.outletId, outlet.id), eq(purchaseOrders.poNumber, poNumber)))
    .limit(1);
  if (!purchaseOrder) {
    const [created] = await db
      .insert(purchaseOrders)
      .values({
        outletId: outlet.id,
        supplierId: supplier.id,
        poNumber,
        status: "received",
        orderDate: new Date(),
        total: "0.00",
        notes: "PO demo laporan sintetis",
        createdBy: ownerId,
      })
      .returning({ id: purchaseOrders.id });
    if (!created) throw new Error(`Seed report PO failed for ${outlet.code}`);
    purchaseOrder = created;
  }

  const specs = [
    { key: "CURRENT", due: 5, total: "100000.00", paid: "0.00", status: "unpaid" },
    { key: "1-30", due: -10, total: "200000.00", paid: "50000.00", status: "partial" },
    { key: "31-60", due: -45, total: "300000.00", paid: "0.00", status: "unpaid" },
    { key: "61-90", due: -75, total: "400000.00", paid: "100000.00", status: "partial" },
    { key: "90PLUS", due: -120, total: "500000.00", paid: "0.00", status: "unpaid" },
    { key: "PAID", due: -10, total: "60000.00", paid: "60000.00", status: "paid" },
    { key: "VOID", due: -10, total: "70000.00", paid: "0.00", status: "void" },
  ] as const;

  for (const spec of specs) {
    const invoiceNumber = `SUP/DEMO/${outlet.code}/${spec.key}`;
    const [existing] = await db
      .select({ id: supplierInvoices.id })
      .from(supplierInvoices)
      .where(
        and(
          eq(supplierInvoices.outletId, outlet.id),
          eq(supplierInvoices.invoiceNumber, invoiceNumber),
        ),
      )
      .limit(1);
    if (existing) continue;
    await db.insert(supplierInvoices).values({
      outletId: outlet.id,
      supplierId: supplier.id,
      purchaseOrderId: purchaseOrder.id,
      invoiceNumber,
      issuedAt: new Date(),
      dueDate: jakartaDayOffset(spec.due),
      total: spec.total,
      paidAmount: spec.paid,
      status: spec.status,
      notes: "Tagihan demo laporan sintetis",
    });
  }
}

async function assertDemoReportsReconcile(
  db: Database,
  outletRows: DemoReportOutlet[],
): Promise<void> {
  for (const outlet of outletRows) {
    const [totals] = await db
      .select({
        transactionCount: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${serviceTransactions.total}), 0)::text`,
      })
      .from(serviceTransactions)
      .where(
        and(eq(serviceTransactions.outletId, outlet.id), eq(serviceTransactions.status, "final")),
      );
    const [paid] = await db
      .select({
        amount: sql<string>`coalesce(sum(${payments.amount}), 0)::text`,
      })
      .from(payments)
      .innerJoin(serviceTransactions, eq(serviceTransactions.id, payments.transactionId))
      .where(
        and(
          eq(serviceTransactions.outletId, outlet.id),
          eq(serviceTransactions.status, "final"),
          sql`${payments.voidedAt} is null`,
        ),
      );
    const totalCents = parseMoney(totals?.total ?? "0");
    const paidCents = parseMoney(paid?.amount ?? "0");
    const outstandingCents = totalCents - paidCents;
    if (paidCents + outstandingCents !== totalCents) {
      throw new Error(`Demo report reconciliation failed for ${outlet.code}`);
    }

    const stockRows = await db
      .select({ partId: inventoryStock.partId, quantityOnHand: inventoryStock.quantityOnHand })
      .from(inventoryStock)
      .where(eq(inventoryStock.outletId, outlet.id));
    for (const row of stockRows) {
      const [ledger] = await db
        .select({ quantity: sql<string>`coalesce(sum(${stockMovements.quantityDelta}), 0)::text` })
        .from(stockMovements)
        .where(and(eq(stockMovements.outletId, outlet.id), eq(stockMovements.partId, row.partId)));
      if (
        parseSignedQuantity(row.quantityOnHand) !== parseSignedQuantity(ledger?.quantity ?? "0")
      ) {
        throw new Error(`Demo stock ledger mismatch for ${outlet.code}`);
      }
    }
    console.log("Demo report reconciliation:", {
      outlet: outlet.code,
      transactions: totals?.transactionCount ?? 0,
      variance: "0.00",
    });
  }
}

async function ensureDemoReports(db: Database): Promise<void> {
  const outletRows = await db
    .select({ id: outlets.id, code: outlets.code, name: outlets.name })
    .from(outlets)
    .where(sql`${outlets.code} in ('DEMO-JKT','DEMO-BDG')`)
    .orderBy(outlets.code);
  if (outletRows.length === 0) return;

  const [owner] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isOwner, true))
    .limit(1);
  if (!owner) return;

  const partRows = await db
    .select({ id: parts.id, sku: parts.sku, name: parts.name })
    .from(parts)
    .where(sql`${parts.sku} in ('OLI-001','FLT-001','BRK-001')`);
  const partsBySku = new Map(partRows.map((row) => [row.sku, row]));
  const oil = partsBySku.get("OLI-001");
  const filter = partsBySku.get("FLT-001");
  const brake = partsBySku.get("BRK-001");
  if (!oil || !filter || !brake) return;

  let [formulaPart] = await db
    .select({ id: parts.id })
    .from(parts)
    .where(eq(parts.sku, "DEMO-FORM"))
    .limit(1);
  if (!formulaPart) {
    const [created] = await db
      .insert(parts)
      .values({
        sku: "DEMO-FORM",
        name: '=HYPERLINK("http://example.com","Part Demo")',
        unit: "pcs",
        costPrice: "10000.00",
        sellingPrice: "15000.00",
      })
      .returning({ id: parts.id });
    if (!created) throw new Error("Seed formula part failed");
    formulaPart = created;
  }

  const seededAt = new Date();
  for (const outlet of outletRows) {
    const { customerId, vehicleId } = await ensureDemoCustomerVehicle(db, outlet);
    const outletMechanics = await ensureDemoMechanics(db, outlet);
    for (const part of [oil, filter, brake, formulaPart]) {
      await ensureDemoStockShapes(db, outlet.id, part.id, owner.id, seededAt);
    }

    const offsets = [-70, -55, -40, -25, -10, -3, 0];
    for (const [index, offset] of offsets.entries()) {
      const createdAt = new Date(`${jakartaDayOffset(offset)}T10:00:00+07:00`);
      const period = periodForInstant(createdAt);
      const invoiceNumber = `INV/DEMO/${outlet.code}/${period}/${String(index + 1).padStart(2, "0")}`;
      const mechanic = outletMechanics[index % outletMechanics.length];
      if (!mechanic) continue;
      const shape = index % 3;
      const lines: DemoReportLine[] =
        shape === 0
          ? [
              {
                lineType: "labour",
                description: "Jasa servis demo laporan",
                mechanicId: mechanic.id,
                quantity: "1.000",
                unitPrice: "150000.00",
              },
            ]
          : shape === 1
            ? [
                {
                  lineType: "part",
                  partId: oil.id,
                  description: oil.name,
                  quantity: "1.000",
                  unitPrice: "95000.00",
                  unitCost: "65000.00",
                },
              ]
            : [
                {
                  lineType: "labour",
                  description: "Jasa tanpa mekanik demo laporan",
                  mechanicId: null,
                  quantity: "1.000",
                  unitPrice: "200000.00",
                },
                {
                  lineType: "part",
                  partId: filter.id,
                  description: filter.name,
                  quantity: "1.000",
                  unitPrice: "60000.00",
                  unitCost: "35000.00",
                },
              ];
      await insertDemoReportTransaction(db, {
        outletId: outlet.id,
        customerId,
        vehicleId,
        invoiceNumber,
        createdAt,
        lines,
        method: DEMO_REPORT_METHODS[index % DEMO_REPORT_METHODS.length] ?? "cash",
        plan: index % 3 === 0 ? "paid" : index % 3 === 1 ? "partial" : "unpaid",
        ownerId: owner.id,
      });
    }

    const voidPeriod = periodForInstant(new Date());
    await insertDemoReportTransaction(db, {
      outletId: outlet.id,
      customerId,
      vehicleId,
      invoiceNumber: `INV/DEMO/${outlet.code}/${voidPeriod}/V1`,
      createdAt: new Date(`${jakartaDayOffset(-5)}T10:00:00+07:00`),
      lines: [
        {
          lineType: "part",
          partId: brake.id,
          description: brake.name,
          quantity: "1.000",
          unitPrice: "450000.00",
          unitCost: "300000.00",
        },
      ],
      method: "cash",
      plan: "paid",
      ownerId: owner.id,
      void: {
        voidedAt: new Date(),
        reason: "@SUM(A1:A2) pembatalan demo sintetis",
        refundMethod: "cash",
        refundReference: " -1+1",
      },
    });
    await insertDemoReportTransaction(db, {
      outletId: outlet.id,
      customerId,
      vehicleId,
      invoiceNumber: `INV/DEMO/${outlet.code}/${voidPeriod}/V2`,
      createdAt: new Date(`${jakartaDayOffset(-15)}T10:00:00+07:00`),
      lines: [
        {
          lineType: "labour",
          description: "Jasa dibatalkan demo sintetis",
          mechanicId: outletMechanics[0]?.id ?? null,
          quantity: "1.000",
          unitPrice: "60000.00",
        },
      ],
      method: "transfer",
      plan: "unpaid",
      ownerId: owner.id,
      void: {
        voidedAt: new Date(Date.now() - 86_400_000),
        reason: "Salah input data demo sintetis",
        refundMethod: "transfer",
        refundReference: "REF/DEMO/V2",
      },
    });

    await ensureDemoReportPayables(db, outlet, owner.id);
  }

  await assertDemoReportsReconcile(db, outletRows);
}

function jakartaDayOffset(offsetDays: number): string {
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

async function ensureDemoStaff(db: Database): Promise<void> {
  const password = process.env.SEED_DEMO_STAFF_PASSWORD;
  if (!password) return;

  const staff = [
    {
      email: "admin.demo@example.com",
      name: "Admin Demo Jakarta",
      role: "admin" as const,
      outletCode: "DEMO-JKT",
    },
    {
      email: "kasir.demo@example.com",
      name: "Kasir Demo Jakarta",
      role: "cashier" as const,
      outletCode: "DEMO-JKT",
    },
    {
      email: "mekanik.demo@example.com",
      name: "Mekanik Demo Bandung",
      role: "mechanic" as const,
      outletCode: "DEMO-BDG",
    },
  ];

  for (const member of staff) {
    const [outlet] = await db
      .select({ id: outlets.id })
      .from(outlets)
      .where(eq(outlets.code, member.outletCode))
      .limit(1);
    if (!outlet) continue;
    const user = await provisionUser({
      email: member.email,
      name: member.name,
      password,
    });
    if (user.isOwner) continue;
    await db
      .insert(outletMemberships)
      .values({ outletId: outlet.id, userId: user.userId, role: member.role })
      .onConflictDoNothing();

    if (member.role === "mechanic") {
      const [mechanic] = await db
        .select({ id: mechanics.id })
        .from(mechanics)
        .where(sql`${mechanics.outletId} = ${outlet.id} AND ${mechanics.userId} IS NULL`)
        .limit(1);
      if (mechanic) {
        await db
          .update(mechanics)
          .set({ userId: user.userId, updatedAt: new Date() })
          .where(eq(mechanics.id, mechanic.id));
      }
    }
  }
}

seed()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Seed failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
  });
