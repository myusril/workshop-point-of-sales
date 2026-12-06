import { eq, sql } from "drizzle-orm";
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
import { parseMoney } from "@workshop/domain";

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
    console.log("Demo data already present; staff accounts ensured if configured.");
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
        receiptNumber: "GR/202612/0001",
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
    await tx.insert(supplierPayments).values({
      outletId: outletA,
      supplierInvoiceId,
      amount: "912500.00",
      method: "transfer",
      reference: "DEMO-TRF-0001",
      paidAt: seededAt,
      createdBy: owner.id,
    });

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
        action: "supplier.payment.create",
        entityType: "supplier_payment",
        metadata: { amount: "912500.00", synthetic: true },
      },
      {
        outletId: outletA,
        actorUserId: owner.id,
        action: "service_transaction.create",
        entityType: "service_transaction",
        entityId: transactionId,
        metadata: { synthetic: true },
      },
    ]);
  });

  await ensureDemoStaff(db);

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
