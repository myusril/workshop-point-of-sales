import { z } from "zod";
import { moneySchema, pageSchema, timestampSchema, uuidSchema } from "./master-data";
import { paymentMethodSchema, positiveMoneySchema } from "./transactions";

/** WP4 supplier invoice/payable and supplier payment contracts. */

export const supplierInvoiceStatusSchema = z.enum(["unpaid", "partial", "paid", "void"]);
export const supplierInvoiceStatusFilterSchema = z
  .enum(["all", "unpaid", "partial", "paid", "void"])
  .default("all");

// Reuse the WP3 payment-method enum; do not maintain a second literal list.
export const supplierPaymentMethodSchema = paymentMethodSchema;

export const supplierInvoiceNumberSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,63}$/, "Nomor invoice tidak valid");

export const createSupplierInvoiceSchema = z
  .object({
    supplierId: uuidSchema,
    purchaseOrderId: uuidSchema,
    invoiceNumber: supplierInvoiceNumberSchema,
    issuedAt: z.iso.date().optional(),
    dueDate: z.iso.date(),
    total: moneySchema,
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((v) => !v.issuedAt || v.dueDate >= v.issuedAt, {
    path: ["dueDate"],
    message: "Jatuh tempo tidak boleh sebelum tanggal invoice",
  });
export type CreateSupplierInvoiceInput = z.infer<typeof createSupplierInvoiceSchema>;

export const supplierInvoiceListQuerySchema = z
  .object({
    cursor: z.string().max(512).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    q: z.string().trim().max(120).optional(),
    status: supplierInvoiceStatusFilterSchema,
    supplierId: uuidSchema.optional(),
    purchaseOrderId: uuidSchema.optional(),
    dueFrom: z.iso.date().optional(),
    dueTo: z.iso.date().optional(),
  })
  .refine((v) => !v.dueFrom || !v.dueTo || v.dueFrom <= v.dueTo, {
    path: ["dueTo"],
    message: "Rentang jatuh tempo tidak valid",
  });
export type SupplierInvoiceListQuery = z.infer<typeof supplierInvoiceListQuerySchema>;

export const agingBucketSchema = z.enum([
  "current",
  "overdue_1_30",
  "overdue_31_60",
  "overdue_61_90",
  "overdue_90_plus",
]);
export type AgingBucket = z.infer<typeof agingBucketSchema>;

export const payableListItemSchema = z.object({
  id: uuidSchema,
  invoiceNumber: z.string(),
  supplier: z.object({ id: uuidSchema, name: z.string() }),
  purchaseOrder: z.object({ id: uuidSchema, poNumber: z.string() }),
  issuedAt: timestampSchema,
  dueDate: z.iso.date(),
  total: moneySchema,
  paidAmount: moneySchema,
  outstanding: moneySchema,
  status: supplierInvoiceStatusSchema,
  daysOverdue: z.number().int(),
  bucket: agingBucketSchema,
});
export type PayableListItem = z.infer<typeof payableListItemSchema>;

export const payableDetailSchema = payableListItemSchema.extend({
  notes: z.string().nullable(),
  paymentCount: z.number().int().nonnegative(),
  lastPaymentAt: timestampSchema.nullable(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  createdBy: z.object({ id: uuidSchema, name: z.string() }),
});
export type PayableDetail = z.infer<typeof payableDetailSchema>;

export const agingBucketSummarySchema = z.object({
  bucket: agingBucketSchema,
  payableCount: z.number().int().nonnegative(),
  total: moneySchema,
  outstanding: moneySchema,
});
export type AgingBucketSummary = z.infer<typeof agingBucketSummarySchema>;

export const recordSupplierPaymentSchema = z
  .object({
    amount: positiveMoneySchema,
    method: supplierPaymentMethodSchema,
    reference: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export type RecordSupplierPaymentInput = z.infer<typeof recordSupplierPaymentSchema>;

export const supplierPaymentSchema = z.object({
  id: uuidSchema,
  amount: moneySchema,
  method: supplierPaymentMethodSchema,
  reference: z.string().nullable(),
  paidAt: timestampSchema,
  voidedAt: timestampSchema.nullable(),
  createdBy: z.object({ id: uuidSchema, name: z.string() }),
});
export type SupplierPayment = z.infer<typeof supplierPaymentSchema>;

export const supplierPaymentResponseSchema = z.object({
  data: z.object({
    payment: supplierPaymentSchema,
    invoice: z.object({
      id: uuidSchema,
      invoiceNumber: z.string(),
      total: moneySchema,
      paidAmount: moneySchema,
      outstanding: moneySchema,
      status: supplierInvoiceStatusSchema,
    }),
  }),
});
export type SupplierPaymentResponse = z.infer<typeof supplierPaymentResponseSchema>;

/** Route #15 returns the invoice payment history as a cursor page. */
export const supplierPaymentListResponseSchema = pageSchema(supplierPaymentSchema);

export const supplierInvoiceResponseSchema = z.object({ data: payableDetailSchema });
export const supplierInvoiceListResponseSchema = z.object({
  data: z.array(payableListItemSchema),
  nextCursor: z.string().optional(),
});
