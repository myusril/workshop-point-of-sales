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
  periodForInstant,
} from "@workshop/domain";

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
    await ensureDemoStaff(db);
    await ensureDemoTransactions(db);
    await ensureDemoPurchasing(db);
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

  await ensureDemoStaff(db);
  await ensureDemoTransactions(db);
  await ensureDemoPurchasing(db);

  const [counts] = await db
    .select({
      outlets: sql<number>`(select count(*)::int from outlets)`,
      customers: sql<number>`(select count(*)::int from customers)`,
      vehicles: sql<number>`(select count(*)::int from vehicles)`,
      parts: sql<number>`(select count(*)::int from parts)`,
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
