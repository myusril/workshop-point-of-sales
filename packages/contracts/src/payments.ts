import { z } from "zod";
import { moneySchema, timestampSchema, uuidSchema } from "./master-data";
import {
  paymentMethodSchema,
  paymentSchema,
  paymentStatusSchema,
  transactionDetailSchema,
  transactionStatusSchema,
} from "./transactions";

export { paymentMethodSchema, paymentSchema };
export type { Payment, PaymentMethod } from "./transactions";

const paymentRequestBase = z
  .object({
    method: paymentMethodSchema,
    amount: moneySchema.refine(
      (value) => !/^0(\.0{1,2})?$/.test(value),
      "Nominal harus lebih dari nol",
    ),
    tenderedAmount: moneySchema.optional(),
    reference: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

/** Frozen request shape. The transport schema below keeps cash-specific error codes. */
export const createPaymentSchema = paymentRequestBase.superRefine((value, ctx) => {
  if (value.method === "cash" && !value.tenderedAmount) {
    ctx.addIssue({
      code: "custom",
      path: ["tenderedAmount"],
      message: "Nominal tunai diterima wajib",
    });
  }
  if (value.method !== "cash" && value.tenderedAmount !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["tenderedAmount"],
      message: "Hanya pembayaran tunai memakai nominal diterima",
    });
  }
});
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

/** Structural parse used by the route; cash rules are enforced with exact error codes. */
export const createPaymentRequestSchema = paymentRequestBase;
export type CreatePaymentRequest = z.infer<typeof createPaymentRequestSchema>;

export const paymentCreateResponseSchema = z.object({
  data: z.object({
    payment: paymentSchema,
    transaction: z.object({
      id: uuidSchema,
      status: transactionStatusSchema,
      paymentStatus: paymentStatusSchema,
      total: moneySchema,
      paidAmount: moneySchema,
      balance: moneySchema,
    }),
  }),
});
export type PaymentCreateResponse = z.infer<typeof paymentCreateResponseSchema>;

export const voidTransactionSchema = z
  .object({
    reason: z.string().trim().min(10).max(500),
    refundMethod: paymentMethodSchema.optional(),
    refundReference: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export type VoidTransactionInput = z.infer<typeof voidTransactionSchema>;

export const voidTransactionResponseSchema = z.object({ data: transactionDetailSchema });
export type VoidTransactionResponse = z.infer<typeof voidTransactionResponseSchema>;

export const paymentSummarySchema = z.object({
  id: uuidSchema,
  method: paymentMethodSchema,
  amount: moneySchema,
  tenderedAmount: moneySchema.nullable(),
  changeAmount: moneySchema.nullable(),
  paidAt: timestampSchema,
  voidedAt: timestampSchema.nullable(),
});
export type PaymentSummary = z.infer<typeof paymentSummarySchema>;
