import { z } from "zod";
import { outletSummarySchema, uuidSchema } from "./master-data";

export * from "./master-data";
export * from "./service-catalogue";
export * from "./imports";
export * from "./transactions";
export * from "./payments";
export * from "./receipts";
export * from "./suppliers";
export * from "./purchase-orders";
export * from "./payables";
export * from "./aging";
export * from "./reports";

export const roleSchema = z.enum(["owner", "admin", "cashier", "mechanic"]);
export type Role = z.infer<typeof roleSchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const healthResponseSchema = z.object({
  data: z.object({
    status: z.literal("ok"),
    database: z.literal("ok"),
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const sessionUserSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  email: z.email(),
  isOwner: z.boolean(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const meResponseSchema = z.object({
  data: z.object({
    user: sessionUserSchema,
    outlets: z.array(outletSummarySchema),
  }),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const outletListResponseSchema = z.object({
  data: z.array(outletSummarySchema),
  nextCursor: z.string().optional(),
});
export type OutletListResponse = z.infer<typeof outletListResponseSchema>;

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const cursorPaginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type CursorPagination = z.infer<typeof cursorPaginationSchema>;

export const outletResponseSchema = z.object({
  data: outletSummarySchema,
});
export type OutletResponse = z.infer<typeof outletResponseSchema>;
