import { z } from "zod";
import {
  moneySchema,
  pageSchema,
  quantitySchema,
  timestampSchema,
  uuidSchema,
} from "./master-data";

/** Shared primitives for the WP3 service-transaction surface. */

export const transactionStatusSchema = z.enum(["final", "void"]);
export type TransactionStatus = z.infer<typeof transactionStatusSchema>;

export const paymentStatusSchema = z.enum(["unpaid", "partial", "paid"]);
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;

export const overrideReasonCodeSchema = z.enum([
  "customer_agreement",
  "promotion",
  "goodwill",
  "correction",
  "other",
]);
export type OverrideReasonCode = z.infer<typeof overrideReasonCodeSchema>;

export const paymentMethodSchema = z.enum(["cash", "transfer", "qris", "debit", "credit"]);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

const namedRefSchema = z.object({ id: uuidSchema, name: z.string() });

export const paymentSchema = z.object({
  id: uuidSchema,
  method: paymentMethodSchema,
  amount: moneySchema,
  tenderedAmount: moneySchema.nullable(),
  changeAmount: moneySchema.nullable(),
  reference: z.string().nullable(),
  paidAt: timestampSchema,
  voidedAt: timestampSchema.nullable(),
  voidedBy: namedRefSchema.nullable(),
});
export type Payment = z.infer<typeof paymentSchema>;

export const positiveQuantitySchema = quantitySchema.refine(
  (value) => !/^0(\.0{1,3})?$/.test(value),
  "Kuantitas harus lebih dari nol",
);

export const positiveMoneySchema = moneySchema.refine(
  (value) => !/^0(\.0{1,2})?$/.test(value),
  "Nominal harus lebih dari nol",
);

const reasonCodeRequiredForDiscount = (
  value: { discountAmount: string; overrideReasonCode?: OverrideReasonCode },
  ctx: z.RefinementCtx,
) => {
  if (
    value.discountAmount !== "0.00" &&
    value.discountAmount !== "0" &&
    !value.overrideReasonCode
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["overrideReasonCode"],
      message: "Kode alasan diskon wajib",
    });
  }
};

export const labourLineInputSchema = z
  .object({
    lineType: z.literal("labour"),
    description: z.string().trim().min(1).max(200),
    quantity: positiveQuantitySchema,
    unitPrice: moneySchema,
    discountAmount: moneySchema.default("0.00"),
    mechanicId: uuidSchema.optional(),
    overrideReasonCode: overrideReasonCodeSchema.optional(),
  })
  .strict()
  .superRefine(reasonCodeRequiredForDiscount);
export type LabourLineInput = z.infer<typeof labourLineInputSchema>;

export const partLineInputSchema = z
  .object({
    lineType: z.literal("part"),
    partId: uuidSchema,
    quantity: positiveQuantitySchema,
    unitPrice: moneySchema.optional(),
    discountAmount: moneySchema.default("0.00"),
    overrideReasonCode: overrideReasonCodeSchema.optional(),
  })
  .strict()
  .superRefine(reasonCodeRequiredForDiscount);
export type PartLineInput = z.infer<typeof partLineInputSchema>;

export const createTransactionSchema = z
  .object({
    customerId: uuidSchema,
    vehicleId: uuidSchema,
    odometer: z.number().int().min(0).max(2_147_483_647).optional(),
    notes: z.string().trim().max(1000).optional(),
    discountAmount: moneySchema.default("0.00"),
    discountReasonCode: overrideReasonCodeSchema.optional(),
    stockOverrideReason: z.string().trim().min(10).max(500).optional(),
    items: z
      .array(z.discriminatedUnion("lineType", [labourLineInputSchema, partLineInputSchema]))
      .min(1)
      .max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.discountAmount !== "0.00" &&
      value.discountAmount !== "0" &&
      !value.discountReasonCode
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["discountReasonCode"],
        message: "Kode alasan diskon wajib",
      });
    }
  });
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type CreateTransactionRequest = z.input<typeof createTransactionSchema>;

/* --------------------------------------------------------------- projections */

export const transactionLineSchema = z.object({
  id: uuidSchema,
  lineType: z.enum(["labour", "part"]),
  description: z.string().nullable(),
  part: z
    .object({ id: uuidSchema, sku: z.string(), name: z.string(), unit: z.string() })
    .nullable(),
  mechanic: namedRefSchema.nullable(),
  quantity: quantitySchema,
  unitPrice: moneySchema,
  discountAmount: moneySchema,
  lineTotal: moneySchema,
  unitCost: moneySchema.nullable(),
});
export type TransactionLine = z.infer<typeof transactionLineSchema>;

export const transactionListItemSchema = z.object({
  id: uuidSchema,
  invoiceNumber: z.string(),
  createdAt: timestampSchema,
  customer: z.object({ id: uuidSchema, name: z.string() }),
  vehicle: z.object({
    id: uuidSchema,
    plateNumber: z.string(),
    make: z.string().nullable(),
    model: z.string().nullable(),
  }),
  odometer: z.number().int().nullable(),
  total: moneySchema,
  status: transactionStatusSchema,
  paymentStatus: paymentStatusSchema,
});
export type TransactionListItem = z.infer<typeof transactionListItemSchema>;

export const transactionDetailSchema = z.object({
  id: uuidSchema,
  outletId: uuidSchema,
  invoiceNumber: z.string(),
  status: transactionStatusSchema,
  paymentStatus: paymentStatusSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  customer: z.object({
    id: uuidSchema,
    name: z.string(),
    phone: z.string(),
    email: z.string().nullable(),
    address: z.string().nullable(),
  }),
  vehicle: z.object({
    id: uuidSchema,
    plateNumber: z.string(),
    make: z.string().nullable(),
    model: z.string().nullable(),
    modelYear: z.number().int().nullable(),
    color: z.string().nullable(),
    lastOdometer: z.number().int().nullable(),
  }),
  odometer: z.number().int().nullable(),
  notes: z.string().nullable(),
  subtotal: moneySchema,
  discountAmount: moneySchema,
  taxRate: moneySchema,
  taxInclusive: z.boolean(),
  taxAmount: moneySchema,
  total: moneySchema,
  paidAmount: moneySchema,
  balance: moneySchema,
  items: z.array(transactionLineSchema),
  payments: z.array(paymentSchema),
  createdBy: namedRefSchema,
  voidedAt: timestampSchema.nullable(),
  voidedBy: namedRefSchema.nullable(),
  voidReason: z.string().nullable(),
  refundMethod: z.enum(["cash", "transfer", "qris", "debit", "credit"]).nullable(),
  refundReference: z.string().nullable(),
});
export type TransactionDetail = z.infer<typeof transactionDetailSchema>;

export const mechanicTransactionLineSchema = z.object({
  id: uuidSchema,
  lineType: z.literal("labour"),
  description: z.string().nullable(),
  quantity: quantitySchema,
  mechanic: namedRefSchema.nullable(),
});
export type MechanicTransactionLine = z.infer<typeof mechanicTransactionLineSchema>;

export const mechanicTransactionDetailSchema = z.object({
  id: uuidSchema,
  invoiceNumber: z.string(),
  createdAt: timestampSchema,
  odometer: z.number().int().nullable(),
  status: transactionStatusSchema,
  vehicle: z.object({
    id: uuidSchema,
    plateNumber: z.string(),
    make: z.string().nullable(),
    model: z.string().nullable(),
    modelYear: z.number().int().nullable(),
    color: z.string().nullable(),
  }),
  items: z.array(mechanicTransactionLineSchema),
});
export type MechanicTransactionDetail = z.infer<typeof mechanicTransactionDetailSchema>;

/* --------------------------------------------------------------------- lists */

export const transactionListQuerySchema = z
  .object({
    cursor: z.string().max(512).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    status: z.enum(["final", "void", "all"]).default("all"),
    paymentStatus: z.enum(["unpaid", "partial", "paid", "all"]).default("all"),
    q: z.string().trim().max(120).optional(),
    customerId: uuidSchema.optional(),
    vehicleId: uuidSchema.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    path: ["to"],
    message: "Rentang tanggal tidak valid",
  });
export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;

export const vehicleHistoryQuerySchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type VehicleHistoryQuery = z.infer<typeof vehicleHistoryQuerySchema>;

export const vehicleHistoryItemSchema = z.object({
  id: uuidSchema,
  invoiceNumber: z.string(),
  createdAt: timestampSchema,
  odometer: z.number().int().nullable(),
  status: transactionStatusSchema,
  paymentStatus: paymentStatusSchema,
  total: moneySchema,
  items: z.array(
    z.object({
      lineType: z.enum(["labour", "part"]),
      description: z.string().nullable(),
      quantity: quantitySchema,
      unitPrice: moneySchema,
      lineTotal: moneySchema,
      mechanic: namedRefSchema.nullable(),
    }),
  ),
});
export type VehicleHistoryItem = z.infer<typeof vehicleHistoryItemSchema>;

export const mechanicVehicleHistoryItemSchema = z.object({
  id: uuidSchema,
  invoiceNumber: z.string(),
  createdAt: timestampSchema,
  odometer: z.number().int().nullable(),
  status: transactionStatusSchema,
  vehicle: z.object({
    id: uuidSchema,
    plateNumber: z.string(),
    make: z.string().nullable(),
    model: z.string().nullable(),
  }),
  items: z.array(mechanicTransactionLineSchema),
});
export type MechanicVehicleHistoryItem = z.infer<typeof mechanicVehicleHistoryItemSchema>;

/* ----------------------------------------------------------------- responses */

export const transactionCreateResponseSchema = z.object({ data: transactionDetailSchema });
export const transactionListResponseSchema = pageSchema(transactionListItemSchema);
export const transactionDetailResponseSchema = z.object({ data: transactionDetailSchema });
export const mechanicTransactionDetailResponseSchema = z.object({
  data: mechanicTransactionDetailSchema,
});
export const vehicleHistoryResponseSchema = pageSchema(vehicleHistoryItemSchema);
export const mechanicVehicleHistoryResponseSchema = pageSchema(mechanicVehicleHistoryItemSchema);
