import { z } from "zod";

export const roleSchema = z.enum(["owner", "admin", "cashier", "mechanic"]);
export type Role = z.infer<typeof roleSchema>;

export const outletRoleSchema = z.enum(["admin", "cashier", "mechanic"]);
export type OutletRole = z.infer<typeof outletRoleSchema>;

export const uuidSchema = z.uuid();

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

export const outletSummarySchema = z.object({
  id: uuidSchema,
  code: z.string(),
  name: z.string(),
  taxRate: z.string(),
  taxInclusive: z.boolean(),
  isActive: z.boolean(),
});
export type OutletSummary = z.infer<typeof outletSummarySchema>;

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

const taxRateSchema = z
  .string()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Tax rate must be a decimal percentage")
  .refine((value) => Number(value) <= 100, "Tax rate must be between 0 and 100")
  .default("11.00");

export const createOutletSchema = z.object({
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
});
export type CreateOutletInput = z.infer<typeof createOutletSchema>;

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
