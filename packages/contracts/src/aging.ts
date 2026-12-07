import { z } from "zod";
import { moneySchema, uuidSchema } from "./master-data";
import { agingBucketSummarySchema, payableListItemSchema } from "./payables";

/** WP4 aging report contracts. */

export const agingQuerySchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  bucket: z
    .enum(["all", "current", "overdue_1_30", "overdue_31_60", "overdue_61_90", "overdue_90_plus"])
    .default("all"),
  supplierId: uuidSchema.optional(),
  q: z.string().trim().max(120).optional(),
});
export type AgingQuery = z.infer<typeof agingQuerySchema>;

export const agingResponseSchema = z.object({
  data: z.object({
    asOf: z.iso.date(),
    currency: z.literal("IDR"),
    totalPayables: z.number().int().nonnegative(),
    totalOutstanding: moneySchema,
    buckets: z.array(agingBucketSummarySchema).length(5),
    payables: z.array(payableListItemSchema),
  }),
  nextCursor: z.string().optional(),
});
export type AgingResponse = z.infer<typeof agingResponseSchema>;
