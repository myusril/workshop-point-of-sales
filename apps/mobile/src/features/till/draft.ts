import {
  calculateTransactionTotals,
  formatMoney,
  formatQuantity,
  parseMoney,
  parseQuantity,
} from "@workshop/domain";
import type {
  CreateTransactionRequest,
  Customer,
  OutletDetail,
  OutletSummary,
  Vehicle,
} from "@workshop/contracts";

export type LabourDraftLine = {
  kind: "labour";
  localId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  mechanicId: string | null;
};

export type PartDraftLine = {
  kind: "part";
  localId: string;
  partId: string;
  sku: string;
  name: string;
  unit: string;
  quantity: string;
  unitPrice: string;
};

export type DraftLine = LabourDraftLine | PartDraftLine;

export type Draft = {
  customer: Customer;
  vehicle: Vehicle;
  odometer: string;
  notes: string;
  lines: DraftLine[];
};

export type DraftTotals = {
  subtotal: bigint;
  discountAmount: bigint;
  taxAmount: bigint;
  total: bigint;
};

export type ParsedAmount = { canonical: string; value: bigint };

export function normalizeDecimalInput(value: string): string {
  return value.trim().replace(",", ".");
}

export function parseMoneyInput(
  value: string,
  options?: { allowZero?: boolean },
): ParsedAmount | null {
  const normalized = normalizeDecimalInput(value);
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(normalized)) return null;
  try {
    const cents = parseMoney(normalized);
    if (!options?.allowZero && cents <= 0n) return null;
    return { canonical: formatMoney(cents), value: cents };
  } catch {
    return null;
  }
}

export function parseQuantityInput(value: string): ParsedAmount | null {
  const normalized = normalizeDecimalInput(value);
  if (!/^\d{1,11}(\.\d{1,3})?$/.test(normalized)) return null;
  try {
    const thousandths = parseQuantity(normalized);
    if (thousandths <= 0n) return null;
    return { canonical: formatQuantity(thousandths), value: thousandths };
  } catch {
    return null;
  }
}

export function calculateDraftTotals(
  lines: readonly DraftLine[],
  outlet: Pick<OutletSummary | OutletDetail, "taxRate" | "taxInclusive">,
): DraftTotals | null {
  if (lines.length === 0) return null;
  try {
    const totals = calculateTransactionTotals({
      lines: lines.map((line) => {
        const quantity = parseQuantityInput(line.quantity);
        const price = parseMoneyInput(line.unitPrice, { allowZero: true });
        if (!quantity || !price) throw new Error("invalid line");
        return { quantity: quantity.value, unitPrice: price.value };
      }),
      transactionDiscount: 0n,
      ratePercent: outlet.taxRate,
      inclusive: outlet.taxInclusive,
    });
    return {
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      total: totals.total,
    };
  } catch {
    return null;
  }
}

/** Exact frozen §3.4 request. Never sends discounts, overrides, or part unitPrice. */
export function buildCreateTransactionInput(draft: Draft): CreateTransactionRequest {
  const items = draft.lines.map((line) => {
    const quantity = parseQuantityInput(line.quantity);
    if (!quantity) throw new Error("Kuantitas tidak valid");
    if (line.kind === "labour") {
      const price = parseMoneyInput(line.unitPrice, { allowZero: true });
      if (!price) throw new Error("Harga tidak valid");
      const item: CreateTransactionRequest["items"][number] = {
        lineType: "labour",
        description: line.description.trim(),
        quantity: quantity.canonical,
        unitPrice: price.canonical,
      };
      if (line.mechanicId) item.mechanicId = line.mechanicId;
      return item;
    }
    const item: CreateTransactionRequest["items"][number] = {
      lineType: "part",
      partId: line.partId,
      quantity: quantity.canonical,
    };
    return item;
  });

  const input: CreateTransactionRequest = {
    customerId: draft.customer.id,
    vehicleId: draft.vehicle.id,
    items,
  };
  const odometer = draft.odometer.trim();
  if (odometer.length > 0) input.odometer = Number.parseInt(odometer, 10);
  const notes = draft.notes.trim();
  if (notes.length > 0) input.notes = notes;
  return input;
}

export type IdempotencyState = { key: string; revision: number };

/**
 * One key per submit revision. Reuse only while the draft revision and the
 * canonical body are unchanged; callers bump `revision` on every edit.
 */
export function idempotencyKeyForRevision(
  current: IdempotencyState | null,
  revision: number,
  generate: () => string,
): { state: IdempotencyState; reused: boolean } {
  if (current && current.revision === revision) {
    return { state: current, reused: true };
  }
  return { state: { key: generate(), revision }, reused: false };
}

export type DraftLineErrors = Record<string, string>;

type ErrorDetails = { code: string | null; details: unknown };

/** Map server stock/validation details onto the stable local line ids. */
export function mapCreateErrorToLineErrors(
  error: ErrorDetails,
  lines: readonly DraftLine[],
): DraftLineErrors {
  const errors: DraftLineErrors = {};

  if (error.code === "STOCK_INSUFFICIENT" && error.details && typeof error.details === "object") {
    const details = error.details;
    if ("partId" in details && typeof details.partId === "string") {
      const line = lines.find(
        (candidate) => candidate.kind === "part" && candidate.partId === details.partId,
      );
      if (line) {
        const available =
          "available" in details && typeof details.available === "string"
            ? details.available
            : null;
        errors[line.localId] =
          available === null ? "Stok tidak mencukupi." : `Stok tersedia ${available}.`;
      }
    }
  }

  if (error.code === "VALIDATION_FAILED" && Array.isArray(error.details)) {
    for (const detail of error.details) {
      if (
        !detail ||
        typeof detail !== "object" ||
        !("path" in detail) ||
        typeof detail.path !== "string" ||
        !("message" in detail) ||
        typeof detail.message !== "string"
      ) {
        continue;
      }
      const match = /^items\.(\d+)\./.exec(detail.path);
      if (!match) continue;
      const index = Number.parseInt(match[1] ?? "", 10);
      const line = lines[index];
      if (line) errors[line.localId] = detail.message;
    }
  }

  return errors;
}
