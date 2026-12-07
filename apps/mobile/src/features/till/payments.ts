import { formatMoney } from "@workshop/domain";
import type { CreatePaymentRequest, PaymentMethod } from "@workshop/contracts";
import { formatIdr } from "@/features/till/format";
import { parseMoneyInput, type ParsedAmount } from "@/features/till/draft";

export type PaymentForm = {
  method: PaymentMethod;
  amount: string;
  tendered: string;
  reference: string;
};

export type PaymentValidation = {
  request: CreatePaymentRequest | null;
  errors: Partial<Record<"amount" | "tendered" | "reference", string>>;
  change: bigint | null;
};

export function validatePayment(form: PaymentForm, balance: bigint): PaymentValidation {
  const errors: PaymentValidation["errors"] = {};

  const amount = parseMoneyInput(form.amount);
  if (!amount) {
    errors.amount = "Nominal pembayaran tidak valid.";
  } else if (amount.value > balance) {
    errors.amount = `Melebihi sisa tagihan ${formatIdr(balance)}.`;
  }

  let tendered: ParsedAmount | null = null;
  if (form.method === "cash") {
    tendered = parseMoneyInput(form.tendered);
    if (!tendered) {
      errors.tendered = "Nominal tunai diterima wajib diisi.";
    } else if (amount && tendered.value < amount.value) {
      errors.tendered = "Nominal diterima kurang dari jumlah pembayaran.";
    }
  }

  const reference = form.reference.trim();
  if (reference.length > 120) {
    errors.reference = "Referensi maksimal 120 karakter.";
  }

  if (!amount || Object.keys(errors).length > 0) {
    return { request: null, errors, change: null };
  }

  const request: CreatePaymentRequest = {
    method: form.method,
    amount: formatMoney(amount.value),
  };
  if (form.method === "cash" && tendered) {
    request.tenderedAmount = formatMoney(tendered.value);
  }
  if (reference.length > 0) request.reference = reference;

  const change = form.method === "cash" && tendered ? tendered.value - amount.value : null;

  return { request, errors, change };
}
