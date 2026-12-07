import { and, eq, isNull, sql } from "drizzle-orm";
import type {
  CreatePaymentRequest,
  PaymentCreateResponse,
  TransactionDetail,
  VoidTransactionInput,
} from "@workshop/contracts";
import {
  canRecordTransactionPayment,
  canVoidTransaction,
  formatMoney,
  parseMoney,
  parseQuantity,
  parseSignedQuantity,
  formatQuantity,
  type Actor,
} from "@workshop/domain";
import { getDb, type Database } from "../db/index";
import {
  auditEvents,
  inventoryStock,
  payments,
  serviceTransactionItems,
  serviceTransactions,
  stockMovements,
  users,
} from "../db/schema";
import { ApiError, forbidden, notFound, validationFailed } from "../errors";
import { resolveActiveOutlet } from "./outlet-scope";
import { idempotentCreate, type Tx } from "./idempotency";
import { loadFinancialDetail } from "./transactions";

type Executor = Database | Tx;

type PaymentProjectionRow = {
  id: string;
  transactionId: string;
  method: string;
  amount: string;
  tenderedAmount: string | null;
  changeAmount: string | null;
  reference: string | null;
  paidAt: Date;
  voidedAt: Date | null;
  voidedBy: string | null;
  voidedByName: string | null;
};

const paymentProjectionColumns = {
  id: payments.id,
  transactionId: payments.transactionId,
  method: payments.method,
  amount: payments.amount,
  tenderedAmount: payments.tenderedAmount,
  changeAmount: payments.changeAmount,
  reference: payments.reference,
  paidAt: payments.paidAt,
  voidedAt: payments.voidedAt,
  voidedBy: payments.voidedBy,
  voidedByName: users.name,
};

async function transactionPaidAmount(exec: Executor, transactionId: string): Promise<bigint> {
  const [row] = await exec
    .select({ paid: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
    .from(payments)
    .where(and(eq(payments.transactionId, transactionId), isNull(payments.voidedAt)));
  return parseMoney(row?.paid ?? "0");
}

async function loadPaymentProjection(
  exec: Executor,
  outletId: string,
  paymentId: string,
): Promise<PaymentProjectionRow> {
  const [row] = await exec
    .select(paymentProjectionColumns)
    .from(payments)
    .leftJoin(users, eq(users.id, payments.voidedBy))
    .where(and(eq(payments.id, paymentId), eq(payments.outletId, outletId)))
    .limit(1);
  if (!row) throw notFound("TRANSACTION_NOT_FOUND");
  return row as PaymentProjectionRow;
}

async function buildPaymentResponse(
  exec: Executor,
  outletId: string,
  paymentId: string,
): Promise<PaymentCreateResponse["data"]> {
  const payment = await loadPaymentProjection(exec, outletId, paymentId);
  const [transaction] = await exec
    .select({
      id: serviceTransactions.id,
      status: serviceTransactions.status,
      paymentStatus: serviceTransactions.paymentStatus,
      total: serviceTransactions.total,
    })
    .from(serviceTransactions)
    .where(eq(serviceTransactions.id, payment.transactionId))
    .limit(1);
  if (!transaction) throw notFound("TRANSACTION_NOT_FOUND");
  const paidAmount = await transactionPaidAmount(exec, transaction.id);
  const total = parseMoney(transaction.total);
  const voided = transaction.status === "void";
  const balance = voided ? 0n : total - paidAmount;
  return {
    payment: {
      id: payment.id,
      method: payment.method as PaymentCreateResponse["data"]["payment"]["method"],
      amount: payment.amount,
      tenderedAmount: payment.tenderedAmount,
      changeAmount: payment.changeAmount,
      reference: payment.reference,
      paidAt: payment.paidAt.toISOString(),
      voidedAt: payment.voidedAt ? payment.voidedAt.toISOString() : null,
      voidedBy: payment.voidedBy
        ? { id: payment.voidedBy, name: payment.voidedByName ?? "" }
        : null,
    },
    transaction: {
      id: transaction.id,
      status: transaction.status as "final" | "void",
      paymentStatus: transaction.paymentStatus as "unpaid" | "partial" | "paid",
      total: transaction.total,
      paidAmount: formatMoney(paidAmount),
      balance: formatMoney(balance),
    },
  };
}

function derivePaymentStatus(paid: bigint, total: bigint): "unpaid" | "partial" | "paid" {
  if (paid <= 0n) return "unpaid";
  if (paid >= total) return "paid";
  return "partial";
}

export async function createPayment(
  actor: Actor,
  outletId: string,
  transactionId: string,
  idempotencyKey: string,
  input: CreatePaymentRequest,
): Promise<{ value: PaymentCreateResponse["data"]; replayed: boolean }> {
  await resolveActiveOutlet(actor, outletId);
  if (!canRecordTransactionPayment(actor, outletId)) {
    throw forbidden("PAYMENT_WRITE_FORBIDDEN");
  }

  const endpoint = `payments.create:${outletId}:${transactionId}`;
  const result = await idempotentCreate<PaymentCreateResponse["data"]>({
    actorId: actor.userId,
    endpoint,
    key: idempotencyKey,
    scope: endpoint,
    input,
    create: (tx) => performPayment(tx, actor, outletId, transactionId, input),
    replay: (tx, ref) => buildPaymentResponse(tx, outletId, ref.replace(/^payment:/, "")),
  });
  return result;
}

async function performPayment(
  tx: Tx,
  actor: Actor,
  outletId: string,
  transactionId: string,
  input: CreatePaymentRequest,
): Promise<{ value: PaymentCreateResponse["data"]; ref: string }> {
  const amount = parseMoney(input.amount);
  if (amount <= 0n) {
    throw validationFailed([{ path: "amount", message: "Nominal harus lebih dari nol" }]);
  }

  let tendered: bigint | null = null;
  let change: bigint | null = null;
  if (input.method === "cash") {
    if (input.tenderedAmount === undefined) {
      throw new ApiError(422, "PAYMENT_TENDERED_REQUIRED", "Nominal tunai diterima wajib", {
        method: "cash",
        amount: input.amount,
      });
    }
    tendered = parseMoney(input.tenderedAmount);
    if (tendered < amount) {
      throw new ApiError(
        422,
        "PAYMENT_TENDERED_INSUFFICIENT",
        "Nominal tunai diterima kurang dari jumlah pembayaran",
        { tendered: input.tenderedAmount, amount: input.amount },
      );
    }
    change = tendered - amount;
  } else if (input.tenderedAmount !== undefined) {
    throw new ApiError(
      422,
      "PAYMENT_TENDERED_NOT_ALLOWED",
      "Hanya pembayaran tunai memakai nominal diterima",
      { method: input.method },
    );
  }

  const [transaction] = await tx
    .select({
      id: serviceTransactions.id,
      status: serviceTransactions.status,
      total: serviceTransactions.total,
    })
    .from(serviceTransactions)
    .where(
      and(eq(serviceTransactions.id, transactionId), eq(serviceTransactions.outletId, outletId)),
    )
    .for("update")
    .limit(1);
  if (!transaction) throw notFound("TRANSACTION_NOT_FOUND");
  if (transaction.status === "void") {
    throw new ApiError(409, "TRANSACTION_VOIDED", "Transaksi sudah dibatalkan");
  }

  const total = parseMoney(transaction.total);
  const paidBefore = await transactionPaidAmount(tx, transactionId);
  const balance = total - paidBefore;
  if (balance <= 0n) {
    throw new ApiError(422, "TRANSACTION_ALREADY_PAID", "Transaksi sudah lunas", {
      total: transaction.total,
      paidAmount: formatMoney(paidBefore),
    });
  }
  if (amount > balance) {
    throw new ApiError(422, "PAYMENT_EXCEEDS_BALANCE", "Pembayaran melebihi sisa tagihan", {
      balance: formatMoney(balance),
      requested: input.amount,
    });
  }

  const [inserted] = await tx
    .insert(payments)
    .values({
      outletId,
      transactionId,
      method: input.method,
      amount: input.amount,
      tenderedAmount: tendered === null ? null : formatMoney(tendered),
      changeAmount: change === null ? null : formatMoney(change),
      reference: input.reference ?? null,
      paidAt: new Date(),
      createdBy: actor.userId,
    })
    .returning({ id: payments.id });
  if (!inserted) throw new Error("Payment insert returned no row");

  const paidAfter = paidBefore + amount;
  const paymentStatus = derivePaymentStatus(paidAfter, total);
  await tx
    .update(serviceTransactions)
    .set({ paymentStatus, updatedAt: new Date() })
    .where(eq(serviceTransactions.id, transactionId));

  await tx.insert(auditEvents).values({
    outletId,
    actorUserId: actor.userId,
    action: "payment.record",
    entityType: "payment",
    entityId: inserted.id,
    metadata: {
      paymentId: inserted.id,
      method: input.method,
      amount: input.amount,
    },
  });

  return {
    value: await buildPaymentResponse(tx, outletId, inserted.id),
    ref: `payment:${inserted.id}`,
  };
}

export async function voidTransaction(
  actor: Actor,
  outletId: string,
  transactionId: string,
  input: VoidTransactionInput,
): Promise<TransactionDetail> {
  await resolveActiveOutlet(actor, outletId);
  if (!canVoidTransaction(actor, outletId)) {
    throw forbidden("TRANSACTION_VOID_FORBIDDEN");
  }

  return getDb().transaction(async (tx) => {
    const [transaction] = await tx
      .select({
        id: serviceTransactions.id,
        status: serviceTransactions.status,
        total: serviceTransactions.total,
        paymentStatus: serviceTransactions.paymentStatus,
      })
      .from(serviceTransactions)
      .where(
        and(eq(serviceTransactions.id, transactionId), eq(serviceTransactions.outletId, outletId)),
      )
      .for("update")
      .limit(1);
    if (!transaction) throw notFound("TRANSACTION_NOT_FOUND");
    if (transaction.status === "void") {
      throw new ApiError(409, "TRANSACTION_ALREADY_VOID", "Transaksi sudah dibatalkan");
    }

    const paidAmount = await transactionPaidAmount(tx, transactionId);
    const hasPaid = paidAmount > 0n;
    if (hasPaid && (!input.refundMethod || !input.refundReference)) {
      throw new ApiError(
        422,
        "REFUND_REQUIRED",
        "Metode dan referensi pengembalian dana wajib untuk transaksi yang sudah dibayar",
        { paidAmount: formatMoney(paidAmount) },
      );
    }
    if (!hasPaid && (input.refundMethod !== undefined || input.refundReference !== undefined)) {
      const details = [
        ...(input.refundMethod !== undefined
          ? [{ path: "refundMethod", message: "Transaksi belum dibayar" }]
          : []),
        ...(input.refundReference !== undefined
          ? [{ path: "refundReference", message: "Transaksi belum dibayar" }]
          : []),
      ];
      throw validationFailed(details);
    }

    const activePayments = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.transactionId, transactionId), isNull(payments.voidedAt)));
    const voidedAt = new Date();

    await tx
      .update(serviceTransactions)
      .set({
        status: "void",
        voidedAt,
        voidedBy: actor.userId,
        voidReason: input.reason,
        refundMethod: input.refundMethod ?? null,
        refundReference: input.refundReference ?? null,
        updatedAt: voidedAt,
      })
      .where(eq(serviceTransactions.id, transactionId));

    if (activePayments.length > 0) {
      await tx
        .update(payments)
        .set({ voidedAt, voidedBy: actor.userId })
        .where(and(eq(payments.transactionId, transactionId), isNull(payments.voidedAt)));
    }

    const partLines = await tx
      .select({
        partId: serviceTransactionItems.partId,
        quantity: serviceTransactionItems.quantity,
        unitCost: serviceTransactionItems.unitCost,
      })
      .from(serviceTransactionItems)
      .where(
        and(
          eq(serviceTransactionItems.transactionId, transactionId),
          eq(serviceTransactionItems.lineType, "part"),
        ),
      );

    const restoreByPart = new Map<string, { quantity: bigint; unitCost: string }>();
    for (const line of partLines) {
      if (!line.partId) continue;
      const current = restoreByPart.get(line.partId);
      const quantity = parseQuantity(line.quantity);
      if (current) {
        current.quantity += quantity;
      } else {
        restoreByPart.set(line.partId, {
          quantity,
          unitCost: line.unitCost ?? "0.00",
        });
      }
    }

    for (const partId of [...restoreByPart.keys()].sort()) {
      const restore = restoreByPart.get(partId);
      if (!restore) continue;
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
      const next = parseSignedQuantity(stock.quantityOnHand) + restore.quantity;
      await tx
        .update(inventoryStock)
        .set({ quantityOnHand: formatQuantity(next), updatedAt: voidedAt })
        .where(eq(inventoryStock.id, stock.id));
      await tx.insert(stockMovements).values({
        outletId,
        partId,
        type: "void",
        quantityDelta: formatQuantity(restore.quantity),
        unitCost: restore.unitCost,
        referenceType: "service_transaction",
        referenceId: transactionId,
        note: null,
        createdBy: actor.userId,
      });
    }

    await tx.insert(auditEvents).values({
      outletId,
      actorUserId: actor.userId,
      action: "transaction.void",
      entityType: "service_transaction",
      entityId: transactionId,
      metadata: {
        paymentCount: activePayments.length,
        refundedAmount: formatMoney(paidAmount),
        refundMethod: input.refundMethod ?? null,
        partLineCount: partLines.length,
        stockRestoredCount: restoreByPart.size,
      },
    });

    return loadFinancialDetail(tx, outletId, transactionId, actor);
  });
}
