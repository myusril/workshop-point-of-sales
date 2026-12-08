import { z } from "zod";
import { moneySchema, timestampSchema, uuidSchema } from "./master-data";

export const serviceCatalogueItemSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  defaultPrice: moneySchema,
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type ServiceCatalogueItem = z.infer<typeof serviceCatalogueItemSchema>;

export const createServiceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    defaultPrice: moneySchema,
    isActive: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  })
  .strict();
export type CreateServiceInput = z.infer<typeof createServiceSchema>;

export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    defaultPrice: moneySchema.optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: "Minimal satu field" });
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
