import { z } from "zod";

/** Shared primitives for WP2 master data and stock endpoints. */

export const uuidSchema = z.uuid();

export const outletRoleSchema = z.enum(["admin", "cashier", "mechanic"]);
export type OutletRole = z.infer<typeof outletRoleSchema>;

export const timestampSchema = z.iso.datetime();

export const moneySchema = z
  .string()
  .regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/, "Nominal tidak valid");
export type Money = z.infer<typeof moneySchema>;

export const quantitySchema = z
  .string()
  .regex(/^(0|[1-9]\d{0,10})(\.\d{1,3})?$/, "Kuantitas tidak valid");
export type Quantity = z.infer<typeof quantitySchema>;

export const signedQuantitySchema = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,10})(\.\d{1,3})?$/, "Kuantitas tidak valid")
  .refine((value) => !/^-?0(\.0{1,3})?$/.test(value), "Kuantitas tidak boleh nol");

/** On-hand balances may be negative only through the audited Owner/Admin override. */
export const stockQuantitySchema = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,10})(\.\d{1,3})?$/, "Kuantitas tidak valid");

export const listQuerySchema = z.object({
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(120).optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export const booleanQuerySchema = z.enum(["true", "false"]).transform((value) => value === "true");

export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), nextCursor: z.string().optional() });
}

/** Empty form text means "not provided"; nullable fields may clear with null. */
const optionalNullableText = (max: number) =>
  z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().trim().min(1).max(max).nullable(),
  );

const optionalEmail = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.email().max(254).optional().nullable(),
);

export const taxRateSchema = z
  .string()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Tax rate must be a decimal percentage")
  .refine((value) => Number(value) <= 100, "Tax rate must be between 0 and 100")
  .default("11.00");

const atLeastOneField = (value: object) => Object.keys(value).length > 0;
const atLeastOneFieldMessage = { message: "Minimal satu field" };

/* ------------------------------------------------------------------ outlets */

export const outletSummarySchema = z.object({
  id: uuidSchema,
  code: z.string(),
  name: z.string(),
  taxRate: z.string(),
  taxInclusive: z.boolean(),
  isActive: z.boolean(),
});
export type OutletSummary = z.infer<typeof outletSummarySchema>;

export const outletDetailSchema = outletSummarySchema.extend({
  receiptHeader: z.string().nullable(),
  receiptFooter: z.string().nullable(),
});
export type OutletDetail = z.infer<typeof outletDetailSchema>;

export const outletDetailResponseSchema = z.object({ data: outletDetailSchema });
export type OutletDetailResponse = z.infer<typeof outletDetailResponseSchema>;

export const createOutletSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(32)
      .regex(/^[A-Z0-9-]+$/, "Use uppercase letters, digits, and hyphens"),
    name: z.string().trim().min(1).max(120),
    taxRate: taxRateSchema,
    taxInclusive: z.boolean().default(false),
    receiptHeader: z.string().trim().max(500).optional(),
    receiptFooter: z.string().trim().max(500).optional(),
  })
  .strict();
export type CreateOutletInput = z.infer<typeof createOutletSchema>;

export const updateOutletSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    taxRate: taxRateSchema.optional(),
    taxInclusive: z.boolean().optional(),
    receiptHeader: z
      .preprocess((value) => (value === "" ? null : value), z.string().trim().max(500).nullable())
      .optional(),
    receiptFooter: z
      .preprocess((value) => (value === "" ? null : value), z.string().trim().max(500).nullable())
      .optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);
export type UpdateOutletInput = z.infer<typeof updateOutletSchema>;

export const outletListQuerySchema = listQuerySchema;

export const deactivateOutletResponseSchema = z.object({
  data: z.object({ id: uuidSchema, isActive: z.literal(false) }),
});
export type DeactivateOutletResponse = z.infer<typeof deactivateOutletResponseSchema>;

/* --------------------------------------------------------------- memberships */

export const membershipSummarySchema = z.object({
  id: uuidSchema,
  outletId: uuidSchema,
  userId: uuidSchema,
  role: outletRoleSchema,
  user: z.object({ id: uuidSchema, name: z.string(), email: z.string() }),
  createdAt: timestampSchema,
});
export type MembershipSummary = z.infer<typeof membershipSummarySchema>;

export const membershipListResponseSchema = pageSchema(membershipSummarySchema);
export type MembershipListResponse = z.infer<typeof membershipListResponseSchema>;

export const createMembershipSchema = z
  .object({
    role: outletRoleSchema,
    userId: uuidSchema.optional(),
    email: z.email().optional(),
    name: z.string().trim().min(1).max(120).optional(),
    password: z.string().min(12).max(128).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.userId && (value.email || value.name || value.password)) {
      ctx.addIssue({
        code: "custom",
        message: "Provide either userId or a staff account, not both",
        path: ["userId"],
      });
    }
    if (!value.userId && !value.email) {
      ctx.addIssue({
        code: "custom",
        message: "Provide userId or email for the staff member",
        path: ["email"],
      });
    }
    if (!value.userId && !value.password) {
      ctx.addIssue({
        code: "custom",
        message: "A temporary password of at least 12 characters is required",
        path: ["password"],
      });
    }
  });
export type CreateMembershipInput = z.infer<typeof createMembershipSchema>;

export const membershipResponseSchema = z.object({
  data: z.object({
    id: uuidSchema,
    outletId: uuidSchema,
    userId: uuidSchema,
    role: outletRoleSchema,
  }),
});
export type MembershipResponse = z.infer<typeof membershipResponseSchema>;

export const updateMembershipSchema = z.object({ role: outletRoleSchema }).strict();
export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;

export const membershipDeleteResponseSchema = z.object({ data: z.object({ id: uuidSchema }) });
export type MembershipDeleteResponse = z.infer<typeof membershipDeleteResponseSchema>;

/* ----------------------------------------------------------------- mechanics */

export const mechanicSchema = z.object({
  id: uuidSchema,
  outletId: uuidSchema,
  userId: uuidSchema.nullable(),
  name: z.string(),
  phone: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type Mechanic = z.infer<typeof mechanicSchema>;

export const createMechanicSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    phone: optionalNullableText(32).optional(),
    userId: uuidSchema.nullable().optional(),
  })
  .strict();
export type CreateMechanicInput = z.infer<typeof createMechanicSchema>;

export const updateMechanicSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: optionalNullableText(32).optional(),
    userId: uuidSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);
export type UpdateMechanicInput = z.infer<typeof updateMechanicSchema>;

export const mechanicListQuerySchema = listQuerySchema.extend({
  isActive: booleanQuerySchema.optional(),
});
export type MechanicListQuery = z.infer<typeof mechanicListQuerySchema>;

export const mechanicResponseSchema = z.object({ data: mechanicSchema });
export const mechanicListResponseSchema = pageSchema(mechanicSchema);
export type MechanicListResponse = z.infer<typeof mechanicListResponseSchema>;

/* ----------------------------------------------------------------- customers */

export const customerSchema = z.object({
  id: uuidSchema,
  outletId: uuidSchema,
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  address: z.string().nullable(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type Customer = z.infer<typeof customerSchema>;

export const restrictedCustomerSchema = z.object({
  id: uuidSchema,
  outletId: uuidSchema,
  name: z.string(),
});
export type RestrictedCustomer = z.infer<typeof restrictedCustomerSchema>;

export const createCustomerSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().min(6).max(32),
    email: optionalEmail,
    address: optionalNullableText(500).optional(),
  })
  .strict();
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(6).max(32).optional(),
    email: optionalEmail,
    address: optionalNullableText(500).optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export const customerResponseSchema = z.object({ data: customerSchema });
export const restrictedCustomerResponseSchema = z.object({ data: restrictedCustomerSchema });
export const customerListResponseSchema = pageSchema(customerSchema);
export const restrictedCustomerListResponseSchema = pageSchema(restrictedCustomerSchema);
export const customerListQuerySchema = listQuerySchema;
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;

/* ------------------------------------------------------------------ vehicles */

export const vehicleSchema = z.object({
  id: uuidSchema,
  outletId: uuidSchema,
  customerId: uuidSchema,
  plateNumber: z.string(),
  make: z.string().nullable(),
  model: z.string().nullable(),
  modelYear: z.number().int().nullable(),
  color: z.string().nullable(),
  vin: z.string().nullable(),
  lastOdometer: z.number().int().nullable(),
  customer: z.object({ id: uuidSchema, name: z.string() }),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type Vehicle = z.infer<typeof vehicleSchema>;

export const createVehicleSchema = z
  .object({
    customerId: uuidSchema,
    plateNumber: z.string().trim().min(1).max(16),
    make: optionalNullableText(60).optional(),
    model: optionalNullableText(60).optional(),
    modelYear: z.number().int().min(1900).max(2100).nullable().optional(),
    color: optionalNullableText(40).optional(),
    vin: optionalNullableText(32).optional(),
    lastOdometer: z.number().int().min(0).max(10_000_000).nullable().optional(),
  })
  .strict();
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;

export const updateVehicleSchema = z
  .object({
    plateNumber: z.string().trim().min(1).max(16).optional(),
    make: optionalNullableText(60).optional(),
    model: optionalNullableText(60).optional(),
    modelYear: z.number().int().min(1900).max(2100).nullable().optional(),
    color: optionalNullableText(40).optional(),
    vin: optionalNullableText(32).optional(),
    lastOdometer: z.number().int().min(0).max(10_000_000).nullable().optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;

export const vehicleResponseSchema = z.object({ data: vehicleSchema });
export const vehicleListResponseSchema = pageSchema(vehicleSchema);
export const vehicleListQuerySchema = listQuerySchema.extend({ customerId: uuidSchema.optional() });
export type VehicleListQuery = z.infer<typeof vehicleListQuerySchema>;

/* --------------------------------------------------------------------- parts */

export const partSummarySchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  name: z.string(),
  unit: z.string(),
  costPrice: moneySchema,
  sellingPrice: moneySchema,
  isActive: z.boolean(),
});
export type PartSummary = z.infer<typeof partSummarySchema>;

export const partSchema = partSummarySchema.extend({
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type Part = z.infer<typeof partSchema>;

export const restrictedPartSchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  name: z.string(),
  unit: z.string(),
  isActive: z.boolean(),
});
export type RestrictedPart = z.infer<typeof restrictedPartSchema>;

export const createPartSchema = z
  .object({
    sku: z.string().trim().min(1).max(64),
    name: z.string().trim().min(1).max(120),
    unit: z.string().trim().min(1).max(16),
    costPrice: moneySchema,
    sellingPrice: moneySchema,
    isActive: z.boolean().optional(),
  })
  .strict();
export type CreatePartInput = z.infer<typeof createPartSchema>;

export const updatePartSchema = z
  .object({
    sku: z.string().trim().min(1).max(64).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    unit: z.string().trim().min(1).max(16).optional(),
    costPrice: moneySchema.optional(),
    sellingPrice: moneySchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(atLeastOneField, atLeastOneFieldMessage);
export type UpdatePartInput = z.infer<typeof updatePartSchema>;

export const partResponseSchema = z.object({ data: partSchema });
export const restrictedPartResponseSchema = z.object({ data: restrictedPartSchema });
export const partListResponseSchema = pageSchema(partSchema);
export const restrictedPartListResponseSchema = pageSchema(restrictedPartSchema);
export const partListQuerySchema = listQuerySchema.extend({
  includeInactive: booleanQuerySchema.optional(),
});
export type PartListQuery = z.infer<typeof partListQuerySchema>;

/* --------------------------------------------------------------------- stock */

export const stockMovementTypeSchema = z.enum([
  "opening",
  "sale",
  "void",
  "receipt",
  "adjustment",
  "transfer",
]);

export const stockRowSchema = z.object({
  part: partSummarySchema,
  quantityOnHand: stockQuantitySchema,
  minimumQuantity: quantitySchema,
  lowStock: z.boolean(),
});
export type StockRow = z.infer<typeof stockRowSchema>;

export const stockListQuerySchema = listQuerySchema.extend({
  lowStock: booleanQuerySchema.optional(),
});
export type StockListQuery = z.infer<typeof stockListQuerySchema>;
export const stockListResponseSchema = pageSchema(stockRowSchema);

export const stockMovementSchema = z.object({
  id: uuidSchema,
  partId: uuidSchema,
  type: stockMovementTypeSchema,
  quantityDelta: signedQuantitySchema,
  unitCost: moneySchema,
  referenceType: z.string().nullable(),
  referenceId: uuidSchema.nullable(),
  note: z.string().nullable(),
  createdBy: uuidSchema.nullable(),
  createdAt: timestampSchema,
});
export type StockMovement = z.infer<typeof stockMovementSchema>;
export const stockMovementListResponseSchema = pageSchema(stockMovementSchema);

export const stockAdjustmentInputSchema = z
  .object({
    partId: uuidSchema,
    quantityDelta: signedQuantitySchema,
    unitCost: moneySchema,
    reason: z.string().trim().min(5).max(500),
  })
  .strict();
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentInputSchema>;

export const stockAdjustmentResponseSchema = z.object({
  data: z.object({
    movementId: uuidSchema,
    partId: uuidSchema,
    quantityDelta: signedQuantitySchema,
    quantityOnHand: quantitySchema,
  }),
});
export type StockAdjustmentResponse = z.infer<typeof stockAdjustmentResponseSchema>;
