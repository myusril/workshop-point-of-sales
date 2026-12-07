import { z } from "zod";
import { timestampSchema, uuidSchema } from "./master-data";

/** WP4 supplier master contracts. Contact fields are Owner/Admin-only PII. */

const supplierText = (max: number) => z.string().trim().min(1).max(max);
const nullableSupplierText = (max: number) =>
  z.preprocess((v) => (v === "" ? null : v), z.string().trim().min(1).max(max).nullable());

export const supplierPhoneSchema = z
  .string()
  .trim()
  .min(6)
  .max(32)
  .regex(/^[+0-9][0-9 ()-]{5,31}$/, "Nomor telepon tidak valid");

export const supplierStatusFilterSchema = z.enum(["active", "inactive", "all"]).default("active");

export const createSupplierSchema = z
  .object({
    name: supplierText(120),
    contactName: nullableSupplierText(120).optional(),
    phone: z.preprocess((v) => (v === "" ? null : v), supplierPhoneSchema.nullable()).optional(),
    email: z.preprocess((v) => (v === "" ? null : v), z.email().max(254).nullable()).optional(),
    address: nullableSupplierText(500).optional(),
    notes: nullableSupplierText(1000).optional(),
  })
  .strict();
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;

export const updateSupplierSchema = z
  .object({
    name: supplierText(120).optional(),
    contactName: nullableSupplierText(120).optional(),
    phone: z.preprocess((v) => (v === "" ? null : v), supplierPhoneSchema.nullable()).optional(),
    email: z.preprocess((v) => (v === "" ? null : v), z.email().max(254).nullable()).optional(),
    address: nullableSupplierText(500).optional(),
    notes: nullableSupplierText(1000).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Minimal satu field" });
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;

export const supplierListQuerySchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(120).optional(),
  status: supplierStatusFilterSchema,
});
export type SupplierListQuery = z.infer<typeof supplierListQuerySchema>;

export const supplierListItemSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  contactName: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  isActive: z.boolean(),
  updatedAt: timestampSchema,
});
export type SupplierListItem = z.infer<typeof supplierListItemSchema>;

export const supplierDetailSchema = supplierListItemSchema.extend({
  address: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: timestampSchema,
});
export type SupplierDetail = z.infer<typeof supplierDetailSchema>;

export const supplierResponseSchema = z.object({ data: supplierDetailSchema });
export const supplierListResponseSchema = z.object({
  data: z.array(supplierListItemSchema),
  nextCursor: z.string().optional(),
});
export const supplierDeactivateResponseSchema = z.object({
  data: z.object({ id: uuidSchema, isActive: z.literal(false) }),
});
export type SupplierDeactivateResponse = z.infer<typeof supplierDeactivateResponseSchema>;
