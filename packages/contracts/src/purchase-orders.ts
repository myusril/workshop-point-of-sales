import { z } from "zod";
import {
  moneySchema,
  pageSchema,
  quantitySchema,
  timestampSchema,
  uuidSchema,
} from "./master-data";
import { positiveQuantitySchema } from "./transactions";

/** WP4 purchase order and goods receipt contracts. */

export const purchaseOrderStatusSchema = z.enum(["ordered", "partially_received", "received"]);
export type PurchaseOrderStatus = z.infer<typeof purchaseOrderStatusSchema>;

export const purchaseOrderStatusFilterSchema = z
  .enum(["all", "ordered", "partially_received", "received"])
  .default("all");

export const purchaseOrderLineInputSchema = z
  .object({
    partId: uuidSchema,
    quantityOrdered: positiveQuantitySchema,
    unitCost: moneySchema,
  })
  .strict();
export type PurchaseOrderLineInput = z.infer<typeof purchaseOrderLineInputSchema>;

export const createPurchaseOrderSchema = z
  .object({
    supplierId: uuidSchema,
    notes: z.string().trim().max(1000).optional(),
    lines: z.array(purchaseOrderLineInputSchema).min(1).max(100),
  })
  .strict()
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.lines.forEach((line, index) => {
      if (seen.has(line.partId)) {
        ctx.addIssue({
          code: "custom",
          path: ["lines", index, "partId"],
          message: "Suku cadang tidak boleh duplikat dalam satu PO",
        });
      }
      seen.add(line.partId);
    });
  });
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;

export const purchaseOrderListQuerySchema = z
  .object({
    cursor: z.string().max(512).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    q: z.string().trim().max(120).optional(),
    status: purchaseOrderStatusFilterSchema,
    supplierId: uuidSchema.optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    path: ["to"],
    message: "Rentang tanggal tidak valid",
  });
export type PurchaseOrderListQuery = z.infer<typeof purchaseOrderListQuerySchema>;

export const purchaseOrderLineSchema = z.object({
  id: uuidSchema,
  part: z.object({ id: uuidSchema, sku: z.string(), name: z.string(), unit: z.string() }),
  quantityOrdered: quantitySchema,
  quantityReceived: quantitySchema,
  remaining: quantitySchema,
  unitCost: moneySchema,
  lineTotal: moneySchema,
});
export type PurchaseOrderLine = z.infer<typeof purchaseOrderLineSchema>;

export const purchaseOrderListItemSchema = z.object({
  id: uuidSchema,
  poNumber: z.string(),
  supplier: z.object({ id: uuidSchema, name: z.string() }),
  status: purchaseOrderStatusSchema,
  orderDate: timestampSchema,
  total: moneySchema,
  lineCount: z.number().int().nonnegative(),
  receivedLineCount: z.number().int().nonnegative(),
  createdAt: timestampSchema,
});
export type PurchaseOrderListItem = z.infer<typeof purchaseOrderListItemSchema>;

export const purchaseOrderDetailSchema = purchaseOrderListItemSchema.extend({
  notes: z.string().nullable(),
  lines: z.array(purchaseOrderLineSchema),
  receiptCount: z.number().int().nonnegative(),
  lastReceivedAt: timestampSchema.nullable(),
  createdBy: z.object({ id: uuidSchema, name: z.string() }),
  updatedAt: timestampSchema,
});
export type PurchaseOrderDetail = z.infer<typeof purchaseOrderDetailSchema>;

export const purchaseOrderResponseSchema = z.object({ data: purchaseOrderDetailSchema });
export const purchaseOrderListResponseSchema = z.object({
  data: z.array(purchaseOrderListItemSchema),
  nextCursor: z.string().optional(),
});

export const goodsReceiptLineInputSchema = z
  .object({
    purchaseOrderLineId: uuidSchema,
    quantityReceived: positiveQuantitySchema,
  })
  .strict();
export type GoodsReceiptLineInput = z.infer<typeof goodsReceiptLineInputSchema>;

export const createGoodsReceiptSchema = z
  .object({
    notes: z.string().trim().max(1000).optional(),
    lines: z.array(goodsReceiptLineInputSchema).min(1).max(100),
  })
  .strict()
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.lines.forEach((line, index) => {
      if (seen.has(line.purchaseOrderLineId)) {
        ctx.addIssue({
          code: "custom",
          path: ["lines", index, "purchaseOrderLineId"],
          message: "Baris PO tidak boleh duplikat dalam satu penerimaan",
        });
      }
      seen.add(line.purchaseOrderLineId);
    });
  });
export type CreateGoodsReceiptInput = z.infer<typeof createGoodsReceiptSchema>;

export const goodsReceiptLineSchema = z.object({
  id: uuidSchema,
  purchaseOrderLineId: uuidSchema,
  part: z.object({ id: uuidSchema, sku: z.string(), name: z.string(), unit: z.string() }),
  quantityReceived: quantitySchema,
  unitCost: moneySchema,
  lineTotal: moneySchema,
});
export type GoodsReceiptLine = z.infer<typeof goodsReceiptLineSchema>;

export const goodsReceiptDetailSchema = z.object({
  id: uuidSchema,
  receiptNumber: z.string(),
  purchaseOrder: z.object({
    id: uuidSchema,
    poNumber: z.string(),
    status: purchaseOrderStatusSchema,
  }),
  receivedAt: timestampSchema,
  receivedBy: z.object({ id: uuidSchema, name: z.string() }),
  notes: z.string().nullable(),
  lines: z.array(goodsReceiptLineSchema),
});
export type GoodsReceiptDetail = z.infer<typeof goodsReceiptDetailSchema>;

export const goodsReceiptListItemSchema = z.object({
  id: uuidSchema,
  receiptNumber: z.string(),
  receivedAt: timestampSchema,
  receivedBy: z.object({ id: uuidSchema, name: z.string() }),
  lineCount: z.number().int().nonnegative(),
});
export type GoodsReceiptListItem = z.infer<typeof goodsReceiptListItemSchema>;

export const goodsReceiptResponseSchema = z.object({ data: goodsReceiptDetailSchema });
export const goodsReceiptListResponseSchema = pageSchema(goodsReceiptListItemSchema);
