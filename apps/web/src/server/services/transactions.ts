import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  lte,
  or,
  type SQL,
} from "drizzle-orm";
import type {
  CreateTransactionInput,
  MechanicTransactionDetail,
  MechanicVehicleHistoryItem,
  TransactionDetail,
  TransactionListItem,
  TransactionListQuery,
  VehicleHistoryItem,
  VehicleHistoryQuery,
} from "@workshop/contracts";
import type { PaymentMethod } from "@workshop/contracts";
import {
  SERVICE_INVOICE_PREFIX,
  calculateTransactionTotals,
  canCreateTransaction,
  canOverrideTransactionValues,
  canReadTransactionFinancials,
  canVoidTransaction,
  formatDocumentNumber,
  formatMoney,
  formatQuantity,
  normalizePhone,
  normalizePlate,
  parseMoney,
  parseQuantity,
  parseSignedQuantity,
  periodForInstant,
  roundHalfUpDiv,
  type Actor,
  type TransactionTotalsResult,
} from "@workshop/domain";
import { getDb, type Database } from "../db/index";
import {
  auditEvents,
  customers,
  documentSequences,
  inventoryStock,
  mechanics,
  parts,
  payments,
  serviceTransactionItems,
  serviceTransactions,
  stockMovements,
  users,
  vehicles,
} from "../db/schema";
import { ApiError, forbidden, notFound, validationFailed } from "../errors";
import { cursorDate, decodeCursor, encodeCursor } from "../pagination";
import { resolveActiveOutlet } from "./outlet-scope";
import { idempotentCreate, type Tx } from "./idempotency";

const MAX_MONEY_CENTS = 99_999_999_999_999n; // numeric(14,2) upper bound
const INVOICE_UNIQUE_CONSTRAINT = "service_transactions_outlet_invoice_unique";

type Executor = Database | Tx;

type UniqueConflictError = { code?: string; constraint?: string; cause?: unknown };

function isInvoiceUniqueConflict(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    const candidate = current as UniqueConflictError;
    if (candidate.code === "23505" && candidate.constraint === INVOICE_UNIQUE_CONSTRAINT) {
      return true;
    }
    current = candidate.cause;
  }
  return false;
}

function jakartaInstant(day: string, endOfDay: boolean): Date {
  const time = endOfDay ? "T23:59:59.999+07:00" : "T00:00:00+07:00";
  return new Date(`${day}${time}`);
}

function requireMoneyBounds(value: bigint, path: string): bigint {
  if (value < 0n || value > MAX_MONEY_CENTS) {
    throw validationFailed([{ path, message: "Nominal melebihi batas numeric(14,2)" }]);
  }
  return value;
}

/* ------------------------------------------------------------- projections */

type HeaderRow = {
  id: string;
  outletId: string;
  invoiceNumber: string;
  status: string;
  paymentStatus: string;
  createdAt: Date;
  updatedAt: Date;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerAddress: string | null;
  vehicleId: string;
  plateNumber: string;
  make: string | null;
  model: string | null;
  modelYear: number | null;
  color: string | null;
  lastOdometer: number | null;
  odometer: number | null;
  notes: string | null;
  subtotal: string;
  discountAmount: string;
  taxRate: string;
  taxInclusive: boolean;
  taxAmount: string;
  total: string;
  createdBy: string;
  voidedAt: Date | null;
  voidedBy: string | null;
  voidReason: string | null;
  refundMethod: string | null;
  refundReference: string | null;
};

type ItemRow = {
  id: string;
  transactionId: string;
  lineType: string;
  description: string | null;
  partId: string | null;
  partSku: string | null;
  partName: string | null;
  partUnit: string | null;
  mechanicId: string | null;
  mechanicName: string | null;
  quantity: string;
  unitPrice: string;
  unitCost: string | null;
  discountAmount: string;
  lineTotal: string;
};

type PaymentRow = {
  id: string;
  method: string;
  amount: string;
  tenderedAmount: string | null;
  changeAmount: string | null;
  reference: string | null;
  paidAt: Date;
  voidedAt: Date | null;
  voidedBy: string | null;
};

const headerColumns = {
  id: serviceTransactions.id,
  outletId: serviceTransactions.outletId,
  invoiceNumber: serviceTransactions.invoiceNumber,
  status: serviceTransactions.status,
  paymentStatus: serviceTransactions.paymentStatus,
  createdAt: serviceTransactions.createdAt,
  updatedAt: serviceTransactions.updatedAt,
  customerId: serviceTransactions.customerId,
  customerName: customers.name,
  customerPhone: customers.phone,
  customerEmail: customers.email,
  customerAddress: customers.address,
  vehicleId: serviceTransactions.vehicleId,
  plateNumber: vehicles.plateNumber,
  make: vehicles.make,
  model: vehicles.model,
  modelYear: vehicles.modelYear,
  color: vehicles.color,
  lastOdometer: vehicles.lastOdometer,
  odometer: serviceTransactions.odometer,
  notes: serviceTransactions.notes,
  subtotal: serviceTransactions.subtotal,
  discountAmount: serviceTransactions.discountAmount,
  taxRate: serviceTransactions.taxRate,
  taxInclusive: serviceTransactions.taxInclusive,
  taxAmount: serviceTransactions.taxAmount,
  total: serviceTransactions.total,
  createdBy: serviceTransactions.createdBy,
  voidedAt: serviceTransactions.voidedAt,
  voidedBy: serviceTransactions.voidedBy,
  voidReason: serviceTransactions.voidReason,
  refundMethod: serviceTransactions.refundMethod,
  refundReference: serviceTransactions.refundReference,
};

const itemColumns = {
  id: serviceTransactionItems.id,
  transactionId: serviceTransactionItems.transactionId,
  lineType: serviceTransactionItems.lineType,
  description: serviceTransactionItems.description,
  partId: serviceTransactionItems.partId,
  partSku: parts.sku,
  partName: parts.name,
  partUnit: parts.unit,
  mechanicId: serviceTransactionItems.mechanicId,
  mechanicName: mechanics.name,
  quantity: serviceTransactionItems.quantity,
  unitPrice: serviceTransactionItems.unitPrice,
  unitCost: serviceTransactionItems.unitCost,
  discountAmount: serviceTransactionItems.discountAmount,
  lineTotal: serviceTransactionItems.lineTotal,
};

const paymentColumns = {
  id: payments.id,
  method: payments.method,
  amount: payments.amount,
  tenderedAmount: payments.tenderedAmount,
  changeAmount: payments.changeAmount,
  reference: payments.reference,
  paidAt: payments.paidAt,
  voidedAt: payments.voidedAt,
  voidedBy: payments.voidedBy,
};

async function loadHeader(exec: Executor, outletId: string, transactionId: string) {
  const [row] = await exec
    .select(headerColumns)
    .from(serviceTransactions)
    .innerJoin(customers, eq(customers.id, serviceTransactions.customerId))
    .innerJoin(vehicles, eq(vehicles.id, serviceTransactions.vehicleId))
    .where(
      and(eq(serviceTransactions.id, transactionId), eq(serviceTransactions.outletId, outletId)),
    )
    .limit(1);
  return row as HeaderRow | undefined;
}

async function loadItems(exec: Executor, transactionId: string): Promise<ItemRow[]> {
  const rows = await exec
    .select(itemColumns)
    .from(serviceTransactionItems)
    .leftJoin(parts, eq(parts.id, serviceTransactionItems.partId))
    .leftJoin(mechanics, eq(mechanics.id, serviceTransactionItems.mechanicId))
    .where(eq(serviceTransactionItems.transactionId, transactionId))
    .orderBy(asc(serviceTransactionItems.createdAt), asc(serviceTransactionItems.id));
  return rows as ItemRow[];
}

async function loadPayments(exec: Executor, transactionId: string): Promise<PaymentRow[]> {
  const rows = await exec
    .select(paymentColumns)
    .from(payments)
    .where(eq(payments.transactionId, transactionId))
    .orderBy(asc(payments.paidAt), asc(payments.id));
  return rows as PaymentRow[];
}

async function loadUserNames(exec: Executor, userIds: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return new Map();
  const rows = await exec
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(inArray(users.id, unique));
  return new Map(rows.map((row) => [row.id, row.name]));
}

function paidAmountFrom(paymentRows: PaymentRow[]): bigint {
  return paymentRows
    .filter((row) => row.voidedAt === null)
    .reduce((sum, row) => sum + parseMoney(row.amount), 0n);
}

function buildFinancialDetail(
  header: HeaderRow,
  itemRows: ItemRow[],
  paymentRows: PaymentRow[],
  names: Map<string, string>,
  options: { showUnitCost: boolean; showVoidFacts: boolean },
): TransactionDetail {
  const paidAmount = paidAmountFrom(paymentRows);
  const total = parseMoney(header.total);
  const voided = header.status === "void";
  const balance = voided ? 0n : total - paidAmount;
  return {
    id: header.id,
    outletId: header.outletId,
    invoiceNumber: header.invoiceNumber,
    status: header.status as TransactionDetail["status"],
    paymentStatus: header.paymentStatus as TransactionDetail["paymentStatus"],
    createdAt: header.createdAt.toISOString(),
    updatedAt: header.updatedAt.toISOString(),
    customer: {
      id: header.customerId,
      name: header.customerName,
      phone: header.customerPhone,
      email: header.customerEmail,
      address: header.customerAddress,
    },
    vehicle: {
      id: header.vehicleId,
      plateNumber: header.plateNumber,
      make: header.make,
      model: header.model,
      modelYear: header.modelYear,
      color: header.color,
      lastOdometer: header.lastOdometer,
    },
    odometer: header.odometer,
    notes: header.notes,
    subtotal: header.subtotal,
    discountAmount: header.discountAmount,
    taxRate: header.taxRate,
    taxInclusive: header.taxInclusive,
    taxAmount: header.taxAmount,
    total: header.total,
    paidAmount: formatMoney(paidAmount),
    balance: formatMoney(balance),
    items: itemRows.map((row) => ({
      id: row.id,
      lineType: row.lineType as TransactionDetail["items"][number]["lineType"],
      description: row.description,
      part:
        row.partId && row.partSku && row.partName && row.partUnit
          ? { id: row.partId, sku: row.partSku, name: row.partName, unit: row.partUnit }
          : null,
      mechanic: row.mechanicId ? { id: row.mechanicId, name: row.mechanicName ?? "" } : null,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
      discountAmount: row.discountAmount,
      lineTotal: row.lineTotal,
      unitCost: options.showUnitCost ? row.unitCost : null,
    })),
    payments: paymentRows.map((row) => ({
      id: row.id,
      method: row.method as TransactionDetail["payments"][number]["method"],
      amount: row.amount,
      tenderedAmount: row.tenderedAmount,
      changeAmount: row.changeAmount,
      reference: row.reference,
      paidAt: row.paidAt.toISOString(),
      voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
      voidedBy: row.voidedBy ? { id: row.voidedBy, name: names.get(row.voidedBy) ?? "" } : null,
    })),
    createdBy: { id: header.createdBy, name: names.get(header.createdBy) ?? "" },
    voidedAt: header.voidedAt ? header.voidedAt.toISOString() : null,
    voidedBy: header.voidedBy
      ? { id: header.voidedBy, name: names.get(header.voidedBy) ?? "" }
      : null,
    voidReason: options.showVoidFacts ? header.voidReason : null,
    refundMethod: (header.refundMethod as PaymentMethod | null) ?? null,
    refundReference: options.showVoidFacts ? header.refundReference : null,
  };
}

function buildMechanicDetail(header: HeaderRow, itemRows: ItemRow[]): MechanicTransactionDetail {
  return {
    id: header.id,
    invoiceNumber: header.invoiceNumber,
    createdAt: header.createdAt.toISOString(),
    odometer: header.odometer,
    status: header.status as MechanicTransactionDetail["status"],
    vehicle: {
      id: header.vehicleId,
      plateNumber: header.plateNumber,
      make: header.make,
      model: header.model,
      modelYear: header.modelYear,
      color: header.color,
    },
    items: itemRows.map((row) => ({
      id: row.id,
      lineType: "labour" as const,
      description: row.description,
      quantity: row.quantity,
      mechanic: row.mechanicId ? { id: row.mechanicId, name: row.mechanicName ?? "" } : null,
    })),
  };
}

export async function loadFinancialDetail(
  exec: Executor,
  outletId: string,
  transactionId: string,
  actor: Actor,
): Promise<TransactionDetail> {
  const header = await loadHeader(exec, outletId, transactionId);
  if (!header) throw notFound("TRANSACTION_NOT_FOUND");
  const itemRows = await loadItems(exec, transactionId);
  const paymentRows = await loadPayments(exec, transactionId);
  const voiderIds = paymentRows
    .map((row) => row.voidedBy)
    .filter((id): id is string => id !== null);
  const names = await loadUserNames(
    exec,
    [header.createdBy, header.voidedBy, ...voiderIds].filter((id): id is string => id !== null),
  );
  return buildFinancialDetail(header, itemRows, paymentRows, names, {
    showUnitCost: canOverrideTransactionValues(actor, outletId),
    showVoidFacts: canVoidTransaction(actor, outletId),
  });
}

async function assignedMechanicRowId(
  exec: Executor,
  outletId: string,
  actor: Actor,
): Promise<string | null> {
  const [row] = await exec
    .select({ id: mechanics.id })
    .from(mechanics)
    .where(and(eq(mechanics.outletId, outletId), eq(mechanics.userId, actor.userId)))
    .limit(1);
  return row?.id ?? null;
}

/* ------------------------------------------------------------------ create */

function requireTotalsInNumericBounds(totals: TransactionTotalsResult): void {
  requireMoneyBounds(totals.subtotal, "subtotal");
  requireMoneyBounds(totals.discountAmount, "discountAmount");
  requireMoneyBounds(totals.taxAmount, "taxAmount");
  requireMoneyBounds(totals.total, "total");
}

export async function createTransaction(
  actor: Actor,
  outletId: string,
  idempotencyKey: string,
  input: CreateTransactionInput,
): Promise<{ detail: TransactionDetail; replayed: boolean }> {
  const outlet = await resolveActiveOutlet(actor, outletId);
  if (!canCreateTransaction(actor, outletId)) {
    throw forbidden("TRANSACTION_WRITE_FORBIDDEN");
  }
  const canOverride = canOverrideTransactionValues(actor, outletId);
  if (input.stockOverrideReason !== undefined && !canOverride) {
    throw forbidden("STOCK_OVERRIDE_FORBIDDEN");
  }
  if (input.discountAmount !== "0.00" && input.discountAmount !== "0" && !canOverride) {
    throw forbidden("DISCOUNT_OVERRIDE_FORBIDDEN");
  }

  const endpoint = `transactions.create:${outletId}`;
  const options = {
    actorId: actor.userId,
    endpoint,
    key: idempotencyKey,
    scope: endpoint,
    input,
    create: (tx: Tx) => performCreate(tx, { actor, outletId, outlet, input, canOverride }),
    replay: async (tx: Tx, ref: string) => {
      const transactionId = ref.replace(/^transaction:/, "");
      return loadFinancialDetail(tx, outletId, transactionId, actor);
    },
  } satisfies Parameters<typeof idempotentCreate<TransactionDetail>>[0];

  for (let attemptIndex = 0; attemptIndex < 2; attemptIndex += 1) {
    try {
      const { value, replayed } = await idempotentCreate(options);
      return { detail: value, replayed };
    } catch (error) {
      if (isInvoiceUniqueConflict(error) && attemptIndex === 0) continue;
      throw error;
    }
  }
  throw new ApiError(409, "INVOICE_CONFLICT", "Konflik nomor invoice setelah percobaan ulang", {
    retryable: true,
  });
}

type CreateContext = {
  actor: Actor;
  outletId: string;
  outlet: { taxRate: string; taxInclusive: boolean };
  input: CreateTransactionInput;
  canOverride: boolean;
};

type LabourLine = Extract<CreateTransactionInput["items"][number], { lineType: "labour" }>;
type PartLine = Extract<CreateTransactionInput["items"][number], { lineType: "part" }>;

type PreparedLine = {
  labour?: LabourLine;
  part?: PartLine;
  quantity: bigint;
  unitPrice: bigint;
  discount: bigint;
};

async function performCreate(
  tx: Tx,
  context: CreateContext,
): Promise<{ value: TransactionDetail; ref: string }> {
  const { actor, outletId, outlet, input, canOverride } = context;

  // 1. Lock the vehicle, load the customer, enforce ownership.
  const [vehicle] = await tx
    .select({
      id: vehicles.id,
      customerId: vehicles.customerId,
      lastOdometer: vehicles.lastOdometer,
    })
    .from(vehicles)
    .where(and(eq(vehicles.id, input.vehicleId), eq(vehicles.outletId, outletId)))
    .for("update")
    .limit(1);
  if (!vehicle) throw notFound("VEHICLE_NOT_FOUND");

  const [customer] = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(
        eq(customers.id, input.customerId),
        eq(customers.outletId, outletId),
        isNull(customers.anonymizedAt),
      ),
    )
    .limit(1);
  if (!customer) throw notFound("CUSTOMER_NOT_FOUND");
  if (vehicle.customerId !== input.customerId) {
    throw new ApiError(422, "VEHICLE_CUSTOMER_MISMATCH", "Kendaraan bukan milik pelanggan ini");
  }

  // 2. Load parts and mechanics.
  const partIds = [
    ...new Set(
      input.items
        .filter((line): line is PartLine => line.lineType === "part")
        .map((line) => line.partId),
    ),
  ].sort();
  const partRows = partIds.length
    ? await tx
        .select({
          id: parts.id,
          sku: parts.sku,
          name: parts.name,
          unit: parts.unit,
          costPrice: parts.costPrice,
          sellingPrice: parts.sellingPrice,
          isActive: parts.isActive,
        })
        .from(parts)
        .where(inArray(parts.id, partIds))
    : [];
  const partById = new Map(partRows.map((row) => [row.id, row]));
  for (const partId of partIds) {
    const part = partById.get(partId);
    if (!part) throw notFound("PART_NOT_FOUND");
    if (!part.isActive) {
      throw new ApiError(422, "PART_INACTIVE", "Sparepart tidak aktif", { partId });
    }
  }

  const mechanicIds = [
    ...new Set(
      input.items
        .filter((line): line is LabourLine => line.lineType === "labour")
        .map((line) => line.mechanicId)
        .filter((id): id is string => id !== undefined),
    ),
  ];
  const mechanicRows = mechanicIds.length
    ? await tx
        .select({ id: mechanics.id, name: mechanics.name, isActive: mechanics.isActive })
        .from(mechanics)
        .where(and(eq(mechanics.outletId, outletId), inArray(mechanics.id, mechanicIds)))
    : [];
  const mechanicById = new Map(mechanicRows.map((row) => [row.id, row]));
  for (const mechanicId of mechanicIds) {
    const mechanic = mechanicById.get(mechanicId);
    if (!mechanic) throw notFound("MECHANIC_NOT_FOUND");
    if (!mechanic.isActive) {
      throw new ApiError(422, "MECHANIC_INACTIVE", "Mekanik tidak aktif", { mechanicId });
    }
  }

  // 3. Validate overrides, build exact line inputs, compute totals once.
  const prepared: PreparedLine[] = input.items.map((line, index) => {
    const quantity = parseQuantity(line.quantity);
    const discount = parseMoney(line.discountAmount ?? "0.00");
    if (discount > 0n && !canOverride) throw forbidden("DISCOUNT_OVERRIDE_FORBIDDEN");
    if (line.lineType === "labour") {
      return {
        labour: line,
        quantity,
        unitPrice: parseMoney(line.unitPrice),
        discount,
      };
    }
    const part = partById.get(line.partId);
    if (!part) throw notFound("PART_NOT_FOUND");
    const catalogue = parseMoney(part.sellingPrice);
    let unitPrice = catalogue;
    if (line.unitPrice !== undefined) {
      const requested = parseMoney(line.unitPrice);
      if (requested !== catalogue) {
        if (!canOverride) throw forbidden("PRICE_OVERRIDE_FORBIDDEN");
        if (!line.overrideReasonCode) {
          throw validationFailed([
            {
              path: `items.${index}.overrideReasonCode`,
              message: "Kode alasan perubahan harga wajib",
            },
          ]);
        }
        unitPrice = requested;
      }
    }
    return { part: line, quantity, unitPrice, discount };
  });

  const transactionDiscount = parseMoney(input.discountAmount ?? "0.00");
  let previewSubtotal = 0n;
  let previewLineDiscount = 0n;
  prepared.forEach((line, index) => {
    const gross = roundHalfUpDiv(line.quantity * line.unitPrice, 1000n);
    if (line.discount > gross) {
      throw validationFailed([
        {
          path: `items.${index}.discountAmount`,
          message: "Diskon melebihi jumlah bruto baris",
        },
      ]);
    }
    requireMoneyBounds(gross, `items.${index}.unitPrice`);
    previewSubtotal += gross;
    previewLineDiscount += line.discount;
  });
  if (transactionDiscount > previewSubtotal - previewLineDiscount) {
    throw validationFailed([
      { path: "discountAmount", message: "Diskon transaksi melebihi subtotal" },
    ]);
  }
  const totals = calculateTransactionTotals({
    lines: prepared.map((line) => ({
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discount: line.discount,
    })),
    transactionDiscount,
    ratePercent: outlet.taxRate,
    inclusive: outlet.taxInclusive,
  });
  totals.lines.forEach((line, index) => {
    requireMoneyBounds(line.gross, `items.${index}.unitPrice`);
  });
  requireTotalsInNumericBounds(totals);

  // 4. Aggregate duplicate part lines; lock stock rows in a stable order.
  const requestedByPart = new Map<string, bigint>();
  for (const line of prepared) {
    if (!line.part) continue;
    requestedByPart.set(
      line.part.partId,
      (requestedByPart.get(line.part.partId) ?? 0n) + line.quantity,
    );
  }
  const sortedPartIds = [...requestedByPart.keys()].sort();

  type StockState = { stockId: string; requested: bigint; next: bigint };
  const stockStates = new Map<string, StockState>();
  const shortages: { partId: string; requested: bigint; available: bigint }[] = [];
  for (const partId of sortedPartIds) {
    await tx
      .insert(inventoryStock)
      .values({ outletId, partId, quantityOnHand: "0", minimumQuantity: "0" })
      .onConflictDoNothing();
    const [stock] = await tx
      .select({ id: inventoryStock.id, quantityOnHand: inventoryStock.quantityOnHand })
      .from(inventoryStock)
      .where(and(eq(inventoryStock.outletId, outletId), eq(inventoryStock.partId, partId)))
      .for("update")
      .limit(1);
    if (!stock) throw new Error("Stock row missing after insert");
    const available = parseSignedQuantity(stock.quantityOnHand);
    const requested = requestedByPart.get(partId) ?? 0n;
    if (available < requested) {
      shortages.push({ partId, requested, available });
      if (!input.stockOverrideReason) {
        throw new ApiError(409, "STOCK_INSUFFICIENT", "Stok tidak mencukupi", {
          partId,
          requested: formatQuantity(requested),
          available: formatQuantity(available),
        });
      }
    }
    stockStates.set(partId, { stockId: stock.id, requested, next: available - requested });
  }

  // 5. Assign the invoice number under a locked sequence row.
  const period = periodForInstant(new Date());
  await tx
    .insert(documentSequences)
    .values({ outletId, docType: "service_invoice", period, lastNumber: 0 })
    .onConflictDoNothing();
  const [sequence] = await tx
    .select({ id: documentSequences.id, lastNumber: documentSequences.lastNumber })
    .from(documentSequences)
    .where(
      and(
        eq(documentSequences.outletId, outletId),
        eq(documentSequences.docType, "service_invoice"),
        eq(documentSequences.period, period),
      ),
    )
    .for("update")
    .limit(1);
  if (!sequence) throw new Error("Document sequence row missing after insert");
  const nextNumber = sequence.lastNumber + 1;
  await tx
    .update(documentSequences)
    .set({ lastNumber: nextNumber, updatedAt: new Date() })
    .where(eq(documentSequences.id, sequence.id));
  const invoiceNumber = formatDocumentNumber({
    prefix: SERVICE_INVOICE_PREFIX,
    period,
    sequence: nextNumber,
  });

  // 6. Insert the final transaction header.
  const [transactionRow] = await tx
    .insert(serviceTransactions)
    .values({
      outletId,
      customerId: input.customerId,
      vehicleId: input.vehicleId,
      invoiceNumber,
      status: "final",
      paymentStatus: "unpaid",
      subtotal: formatMoney(totals.subtotal),
      discountAmount: formatMoney(totals.discountAmount),
      taxRate: outlet.taxRate,
      taxInclusive: outlet.taxInclusive,
      taxAmount: formatMoney(totals.taxAmount),
      total: formatMoney(totals.total),
      odometer: input.odometer ?? null,
      notes: input.notes ?? null,
      createdBy: actor.userId,
    })
    .returning({ id: serviceTransactions.id });
  if (!transactionRow) throw new Error("Transaction insert returned no row");
  const transactionId = transactionRow.id;

  // 7. Insert items in input order.
  const itemValues = prepared.map((line, index) => {
    const lineTotals = totals.lines[index];
    if (!lineTotals) throw new Error("Missing domain totals for line");
    if (line.labour) {
      return {
        transactionId,
        lineType: "labour" as const,
        partId: null,
        description: line.labour.description,
        mechanicId: line.labour.mechanicId ?? null,
        quantity: formatQuantity(line.quantity),
        unitPrice: formatMoney(line.unitPrice),
        unitCost: null,
        discountAmount: formatMoney(line.discount),
        lineTotal: formatMoney(lineTotals.total),
      };
    }
    const part = partById.get(line.part?.partId ?? "");
    if (!part) throw notFound("PART_NOT_FOUND");
    return {
      transactionId,
      lineType: "part" as const,
      partId: part.id,
      description: part.name,
      mechanicId: null,
      quantity: formatQuantity(line.quantity),
      unitPrice: formatMoney(line.unitPrice),
      unitCost: part.costPrice,
      discountAmount: formatMoney(line.discount),
      lineTotal: formatMoney(lineTotals.total),
    };
  });
  const insertedItems = await tx
    .insert(serviceTransactionItems)
    .values(itemValues)
    .returning({ id: serviceTransactionItems.id });

  // 8. Update on-hand; one sale movement per part (duplicates share one movement).
  for (const partId of sortedPartIds) {
    const state = stockStates.get(partId);
    const part = partById.get(partId);
    if (!state || !part) throw new Error("Missing stock state for part");
    await tx
      .update(inventoryStock)
      .set({ quantityOnHand: formatQuantity(state.next), updatedAt: new Date() })
      .where(eq(inventoryStock.id, state.stockId));
    await tx.insert(stockMovements).values({
      outletId,
      partId,
      type: "sale",
      quantityDelta: formatQuantity(-state.requested),
      unitCost: part.costPrice,
      referenceType: "service_transaction",
      referenceId: transactionId,
      note: input.stockOverrideReason ?? null,
      createdBy: actor.userId,
    });
  }

  // 9. Odometer only moves forward.
  if (
    input.odometer !== undefined &&
    (vehicle.lastOdometer === null || input.odometer > vehicle.lastOdometer)
  ) {
    await tx
      .update(vehicles)
      .set({ lastOdometer: input.odometer, updatedAt: new Date() })
      .where(eq(vehicles.id, input.vehicleId));
  }

  // 10. Append-only audit events with allow-listed metadata only.
  const labourLineCount = prepared.filter((line) => line.labour).length;
  const partLineCount = prepared.length - labourLineCount;
  const auditRows: {
    outletId: string;
    actorUserId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
  }[] = [
    {
      outletId,
      actorUserId: actor.userId,
      action: "transaction.create",
      entityType: "service_transaction",
      entityId: transactionId,
      metadata: {
        invoiceNumber,
        itemCount: prepared.length,
        labourLineCount,
        partLineCount,
        subtotal: formatMoney(totals.subtotal),
        discountAmount: formatMoney(totals.discountAmount),
        taxAmount: formatMoney(totals.taxAmount),
        total: formatMoney(totals.total),
      },
    },
  ];
  prepared.forEach((line, index) => {
    const itemId = insertedItems[index]?.id;
    if (!itemId) throw new Error("Missing inserted item id");
    if (line.part) {
      const part = partById.get(line.part.partId);
      if (
        part &&
        line.part.unitPrice !== undefined &&
        line.unitPrice !== parseMoney(part.sellingPrice)
      ) {
        auditRows.push({
          outletId,
          actorUserId: actor.userId,
          action: "transaction.price_override",
          entityType: "service_transaction",
          entityId: transactionId,
          metadata: {
            itemId,
            partId: part.id,
            catalogueUnitPrice: part.sellingPrice,
            overrideUnitPrice: formatMoney(line.unitPrice),
            quantity: formatQuantity(line.quantity),
            reasonCode: line.part.overrideReasonCode ?? null,
          },
        });
      }
    }
    if (line.discount > 0n) {
      const reasonCode = line.labour
        ? (line.labour.overrideReasonCode ?? null)
        : (line.part?.overrideReasonCode ?? null);
      auditRows.push({
        outletId,
        actorUserId: actor.userId,
        action: "transaction.discount_override",
        entityType: "service_transaction",
        entityId: transactionId,
        metadata: {
          scope: "line",
          itemId,
          reasonCode,
          discountAmount: formatMoney(line.discount),
        },
      });
    }
  });
  if (transactionDiscount > 0n) {
    auditRows.push({
      outletId,
      actorUserId: actor.userId,
      action: "transaction.discount_override",
      entityType: "service_transaction",
      entityId: transactionId,
      metadata: {
        scope: "transaction",
        reasonCode: input.discountReasonCode ?? null,
        discountAmount: formatMoney(transactionDiscount),
      },
    });
  }
  for (const shortage of shortages) {
    auditRows.push({
      outletId,
      actorUserId: actor.userId,
      action: "transaction.stock_override",
      entityType: "service_transaction",
      entityId: transactionId,
      metadata: {
        partId: shortage.partId,
        requested: formatQuantity(shortage.requested),
        available: formatQuantity(shortage.available),
        override: true,
      },
    });
  }
  await tx.insert(auditEvents).values(auditRows);

  const detail = await loadFinancialDetail(tx, outletId, transactionId, actor);
  return { value: detail, ref: `transaction:${transactionId}` };
}

/* -------------------------------------------------------------------- list */

export async function listTransactionsPage(
  actor: Actor,
  outletId: string,
  query: TransactionListQuery,
): Promise<{ data: TransactionListItem[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canReadTransactionFinancials(actor, outletId)) {
    throw forbidden("TRANSACTION_READ_FORBIDDEN");
  }

  const conditions: SQL[] = [eq(serviceTransactions.outletId, outletId)];
  if (query.status !== "all") conditions.push(eq(serviceTransactions.status, query.status));
  if (query.paymentStatus !== "all") {
    conditions.push(eq(serviceTransactions.paymentStatus, query.paymentStatus));
  }
  if (query.from) {
    conditions.push(gte(serviceTransactions.createdAt, jakartaInstant(query.from, false)));
  }
  if (query.to) {
    conditions.push(lte(serviceTransactions.createdAt, jakartaInstant(query.to, true)));
  }
  if (query.q) {
    const phone = normalizePhone(query.q);
    const plate = normalizePlate(query.q);
    const search: SQL[] = [
      ilike(serviceTransactions.invoiceNumber, `%${query.q}%`),
      ilike(customers.name, `%${query.q}%`),
    ];
    if (phone) search.push(ilike(customers.normalizedPhone, `%${phone}%`));
    if (plate) search.push(ilike(vehicles.normalizedPlate, `%${plate}%`));
    conditions.push(or(...search) as SQL);
  }
  if (query.customerId) conditions.push(eq(serviceTransactions.customerId, query.customerId));
  if (query.vehicleId) conditions.push(eq(serviceTransactions.vehicleId, query.vehicleId));
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const createdAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(serviceTransactions.createdAt, createdAt),
        and(eq(serviceTransactions.createdAt, createdAt), lt(serviceTransactions.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const rows = await getDb()
    .select({
      id: serviceTransactions.id,
      invoiceNumber: serviceTransactions.invoiceNumber,
      createdAt: serviceTransactions.createdAt,
      customerId: serviceTransactions.customerId,
      customerName: customers.name,
      vehicleId: serviceTransactions.vehicleId,
      plateNumber: vehicles.plateNumber,
      make: vehicles.make,
      model: vehicles.model,
      odometer: serviceTransactions.odometer,
      total: serviceTransactions.total,
      status: serviceTransactions.status,
      paymentStatus: serviceTransactions.paymentStatus,
    })
    .from(serviceTransactions)
    .innerJoin(customers, eq(customers.id, serviceTransactions.customerId))
    .innerJoin(vehicles, eq(vehicles.id, serviceTransactions.vehicleId))
    .where(and(...conditions))
    .orderBy(desc(serviceTransactions.createdAt), desc(serviceTransactions.id))
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    data: page.map((row) => ({
      id: row.id,
      invoiceNumber: row.invoiceNumber,
      createdAt: row.createdAt.toISOString(),
      customer: { id: row.customerId, name: row.customerName },
      vehicle: {
        id: row.vehicleId,
        plateNumber: row.plateNumber,
        make: row.make,
        model: row.model,
      },
      odometer: row.odometer,
      total: row.total,
      status: row.status as TransactionListItem["status"],
      paymentStatus: row.paymentStatus as TransactionListItem["paymentStatus"],
    })),
    ...(rows.length > limit && last
      ? { nextCursor: encodeCursor([last.createdAt.toISOString()], last.id) }
      : {}),
  };
}

/* ------------------------------------------------------------------ detail */

export async function getTransactionDetail(
  actor: Actor,
  outletId: string,
  transactionId: string,
): Promise<TransactionDetail | MechanicTransactionDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (canReadTransactionFinancials(actor, outletId)) {
    return loadFinancialDetail(getDb(), outletId, transactionId, actor);
  }

  const mechanicId = await assignedMechanicRowId(getDb(), outletId, actor);
  if (!mechanicId) throw notFound("TRANSACTION_NOT_FOUND");
  const header = await loadHeader(getDb(), outletId, transactionId);
  if (!header) throw notFound("TRANSACTION_NOT_FOUND");
  const itemRows = await getDb()
    .select(itemColumns)
    .from(serviceTransactionItems)
    .leftJoin(parts, eq(parts.id, serviceTransactionItems.partId))
    .leftJoin(mechanics, eq(mechanics.id, serviceTransactionItems.mechanicId))
    .where(
      and(
        eq(serviceTransactionItems.transactionId, transactionId),
        eq(serviceTransactionItems.lineType, "labour"),
        eq(serviceTransactionItems.mechanicId, mechanicId),
      ),
    )
    .orderBy(asc(serviceTransactionItems.createdAt), asc(serviceTransactionItems.id));
  if (itemRows.length === 0) throw notFound("TRANSACTION_NOT_FOUND");
  return buildMechanicDetail(header, itemRows as ItemRow[]);
}

/* ----------------------------------------------------------------- history */

export async function listVehicleHistoryPage(
  actor: Actor,
  outletId: string,
  vehicleId: string,
  query: VehicleHistoryQuery,
): Promise<{ data: (VehicleHistoryItem | MechanicVehicleHistoryItem)[]; nextCursor?: string }> {
  await resolveActiveOutlet(actor, outletId);
  const [vehicle] = await getDb()
    .select({
      id: vehicles.id,
      plateNumber: vehicles.plateNumber,
      make: vehicles.make,
      model: vehicles.model,
    })
    .from(vehicles)
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.outletId, outletId)))
    .limit(1);
  if (!vehicle) throw notFound("VEHICLE_NOT_FOUND");

  const financial = canReadTransactionFinancials(actor, outletId);
  const mechanicId = financial ? null : await assignedMechanicRowId(getDb(), outletId, actor);
  if (!financial && !mechanicId) return { data: [] };

  const conditions: SQL[] = [eq(serviceTransactions.vehicleId, vehicleId)];
  if (mechanicId) {
    conditions.push(
      inArray(
        serviceTransactions.id,
        getDb()
          .select({ id: serviceTransactionItems.transactionId })
          .from(serviceTransactionItems)
          .where(
            and(
              eq(serviceTransactionItems.lineType, "labour"),
              eq(serviceTransactionItems.mechanicId, mechanicId),
            ),
          ),
      ),
    );
  }
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor);
    const createdAt = cursorDate(cursor.keys[0] ?? null);
    conditions.push(
      or(
        lt(serviceTransactions.createdAt, createdAt),
        and(eq(serviceTransactions.createdAt, createdAt), lt(serviceTransactions.id, cursor.id)),
      ) as SQL,
    );
  }

  const limit = query.limit;
  const headers = await getDb()
    .select({
      id: serviceTransactions.id,
      invoiceNumber: serviceTransactions.invoiceNumber,
      createdAt: serviceTransactions.createdAt,
      odometer: serviceTransactions.odometer,
      status: serviceTransactions.status,
      paymentStatus: serviceTransactions.paymentStatus,
      total: serviceTransactions.total,
    })
    .from(serviceTransactions)
    .where(and(...conditions))
    .orderBy(desc(serviceTransactions.createdAt), desc(serviceTransactions.id))
    .limit(limit + 1);
  const page = headers.slice(0, limit);
  const transactionIds = page.map((row) => row.id);

  const itemRows = transactionIds.length
    ? ((await getDb()
        .select(itemColumns)
        .from(serviceTransactionItems)
        .leftJoin(parts, eq(parts.id, serviceTransactionItems.partId))
        .leftJoin(mechanics, eq(mechanics.id, serviceTransactionItems.mechanicId))
        .where(
          mechanicId
            ? and(
                inArray(serviceTransactionItems.transactionId, transactionIds),
                eq(serviceTransactionItems.lineType, "labour"),
                eq(serviceTransactionItems.mechanicId, mechanicId),
              )
            : inArray(serviceTransactionItems.transactionId, transactionIds),
        )
        .orderBy(
          asc(serviceTransactionItems.createdAt),
          asc(serviceTransactionItems.id),
        )) as ItemRow[])
    : [];

  const itemsByTransaction = new Map<string, ItemRow[]>();
  for (const row of itemRows) {
    const list = itemsByTransaction.get(row.transactionId) ?? [];
    list.push(row);
    itemsByTransaction.set(row.transactionId, list);
  }

  const last = page[page.length - 1];
  const nextCursor =
    headers.length > limit && last
      ? encodeCursor([last.createdAt.toISOString()], last.id)
      : undefined;

  if (financial) {
    const data: VehicleHistoryItem[] = page.map((row) => ({
      id: row.id,
      invoiceNumber: row.invoiceNumber,
      createdAt: row.createdAt.toISOString(),
      odometer: row.odometer,
      status: row.status as VehicleHistoryItem["status"],
      paymentStatus: row.paymentStatus as VehicleHistoryItem["paymentStatus"],
      total: row.total,
      items: (itemsByTransaction.get(row.id) ?? []).map((item) => ({
        lineType: item.lineType as VehicleHistoryItem["items"][number]["lineType"],
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
        mechanic: item.mechanicId ? { id: item.mechanicId, name: item.mechanicName ?? "" } : null,
      })),
    }));
    return { data, ...(nextCursor ? { nextCursor } : {}) };
  }

  const data: MechanicVehicleHistoryItem[] = page.map((row) => ({
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    createdAt: row.createdAt.toISOString(),
    odometer: row.odometer,
    status: row.status as MechanicVehicleHistoryItem["status"],
    vehicle: {
      id: vehicle.id,
      plateNumber: vehicle.plateNumber,
      make: vehicle.make,
      model: vehicle.model,
    },
    items: (itemsByTransaction.get(row.id) ?? []).map((item) => ({
      id: item.id,
      lineType: "labour" as const,
      description: item.description,
      quantity: item.quantity,
      mechanic: item.mechanicId ? { id: item.mechanicId, name: item.mechanicName ?? "" } : null,
    })),
  }));
  return { data, ...(nextCursor ? { nextCursor } : {}) };
}
