import { z } from "zod";
import {
  moneySchema,
  quantitySchema,
  stockQuantitySchema,
  timestampSchema,
  uuidSchema,
} from "./master-data";
import { agingBucketSummarySchema, payableListItemSchema } from "./payables";
import { paymentMethodSchema } from "./transactions";

/** WP5 read-only report contracts. */

export const reportSlugSchema = z.enum([
  "daily-sales",
  "revenue",
  "mechanic-workload",
  "stock",
  "payables-aging",
  "void-log",
]);
export type ReportSlug = z.infer<typeof reportSlugSchema>;

export const reportOutletParamSchema = z.string().min(1).max(64);

const rangeShape = {
  outletId: reportOutletParamSchema,
  from: z.iso.date(),
  to: z.iso.date(),
};

const pagedRangeShape = {
  ...rangeShape,
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
};

const orderedRange = (value: { from: string; to: string }, ctx: z.RefinementCtx) => {
  if (value.from > value.to) {
    ctx.addIssue({ code: "custom", path: ["to"], message: "Rentang tanggal tidak valid" });
  }
};

export const reportIncludeVoidSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

// Daily sales and revenue are fixed-size aggregates: no cursor/limit.
export const dailySalesQuerySchema = z
  .object({ ...rangeShape, includeVoid: reportIncludeVoidSchema })
  .strict()
  .superRefine(orderedRange);
export type DailySalesQuery = z.infer<typeof dailySalesQuerySchema>;

export const revenueQuerySchema = dailySalesQuerySchema;
export type RevenueQuery = z.infer<typeof revenueQuerySchema>;

export const mechanicWorkloadQuerySchema = z
  .object({
    ...pagedRangeShape,
    includeVoid: reportIncludeVoidSchema,
    mechanicId: z.uuid().optional(),
  })
  .strict()
  .superRefine(orderedRange);
export type MechanicWorkloadQuery = z.infer<typeof mechanicWorkloadQuerySchema>;

const stockBaseQuerySchema = z
  .object({
    ...pagedRangeShape,
    view: z.enum(["on-hand", "movements"]).default("on-hand"),
    lowStock: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    partId: z.uuid().optional(),
  })
  .strict()
  .superRefine(orderedRange);

export const stockQuerySchema = stockBaseQuerySchema.superRefine((value, ctx) => {
  if (value.view === "on-hand" && value.partId) {
    ctx.addIssue({
      code: "custom",
      path: ["partId"],
      message: "Filter partId hanya berlaku untuk pergerakan stok",
    });
  }
});
export type StockQuery = z.infer<typeof stockQuerySchema>;

export const payablesAgingReportQuerySchema = z
  .object({
    outletId: reportOutletParamSchema,
    cursor: z.string().max(512).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    bucket: z
      .enum(["all", "current", "overdue_1_30", "overdue_31_60", "overdue_61_90", "overdue_90_plus"])
      .default("all"),
    supplierId: z.uuid().optional(),
  })
  .strict();
export type PayablesAgingReportQuery = z.infer<typeof payablesAgingReportQuerySchema>;

export const voidLogQuerySchema = z
  .object({ ...pagedRangeShape })
  .strict()
  .superRefine(orderedRange);
export type VoidLogQuery = z.infer<typeof voidLogQuerySchema>;

export const reportQuerySchemas = {
  "daily-sales": dailySalesQuerySchema,
  revenue: revenueQuerySchema,
  "mechanic-workload": mechanicWorkloadQuerySchema,
  stock: stockQuerySchema,
  "payables-aging": payablesAgingReportQuerySchema,
  "void-log": voidLogQuerySchema,
} as const;

/* ------------------------------------------------------------ response primitives */

export const reportOutletRefSchema = z.object({
  id: uuidSchema,
  code: z.string(),
  name: z.string(),
});
export type ReportOutletRef = z.infer<typeof reportOutletRefSchema>;

export const reportScopeSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("outlet"), outlets: z.array(reportOutletRefSchema).length(1) }),
  z.object({
    mode: z.literal("consolidated"),
    outlets: z.array(reportOutletRefSchema).min(1),
  }),
]);
export type ReportScope = z.infer<typeof reportScopeSchema>;

export const reportRangeSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  timezone: z.literal("Asia/Jakarta"),
});
export type ReportRange = z.infer<typeof reportRangeSchema>;

export const dailyMetricsSchema = z.object({
  transactionCount: z.number().int().nonnegative(),
  labourTotal: moneySchema,
  partsTotal: moneySchema,
  subtotal: moneySchema,
  discount: moneySchema,
  tax: moneySchema,
  total: moneySchema,
  paid: moneySchema,
  outstanding: moneySchema,
  billed: moneySchema,
  variance: moneySchema,
  refunds: moneySchema,
});
export type DailyMetrics = z.infer<typeof dailyMetricsSchema>;

export const voidSummarySchema = z.object({
  count: z.number().int().nonnegative(),
  total: moneySchema,
  refunded: moneySchema,
});
export type VoidSummary = z.infer<typeof voidSummarySchema>;

/* ------------------------------------------------------------------- daily sales */

const dailyOutletRowSchema = dailyMetricsSchema.extend({ outlet: reportOutletRefSchema });

export const dailySalesDataSchema = z.object({
  report: z.literal("daily-sales"),
  scope: reportScopeSchema,
  range: reportRangeSchema,
  currency: z.literal("IDR"),
  rows: z.array(dailyOutletRowSchema),
  totals: dailyMetricsSchema,
  void: voidSummarySchema.extend({
    rows: z.array(voidSummarySchema.extend({ outlet: reportOutletRefSchema })).nullable(),
  }),
});
export type DailySalesData = z.infer<typeof dailySalesDataSchema>;

export const dailySalesResponseSchema = z.object({ data: dailySalesDataSchema });
export type DailySalesResponse = z.infer<typeof dailySalesResponseSchema>;

/* ---------------------------------------------------------------------- revenue */

export const revenueMethodRowSchema = z.object({
  method: paymentMethodSchema,
  paymentCount: z.number().int().nonnegative(),
  amount: moneySchema,
});
export type RevenueMethodRow = z.infer<typeof revenueMethodRowSchema>;

export const revenueLineTypeRowSchema = z.object({
  lineType: z.enum(["labour", "part"]),
  lineCount: z.number().int().nonnegative(),
  quantity: quantitySchema,
  amount: moneySchema,
});
export type RevenueLineTypeRow = z.infer<typeof revenueLineTypeRowSchema>;

const revenueTotalsSchema = z.object({
  methods: z.array(revenueMethodRowSchema).length(5),
  lineTypes: z.array(revenueLineTypeRowSchema).length(2),
  paymentTotal: moneySchema,
  lineTotal: moneySchema,
});

const revenueOutletRowSchema = z.object({
  outlet: reportOutletRefSchema,
  methods: z.array(revenueMethodRowSchema).length(5),
  lineTypes: z.array(revenueLineTypeRowSchema).length(2),
});

export const revenueDataSchema = z.object({
  report: z.literal("revenue"),
  scope: reportScopeSchema,
  range: reportRangeSchema,
  currency: z.literal("IDR"),
  rows: z.array(revenueOutletRowSchema),
  totals: revenueTotalsSchema,
  void: z
    .object({
      rows: z.array(revenueOutletRowSchema),
      totals: revenueTotalsSchema,
    })
    .nullable(),
});
export type RevenueData = z.infer<typeof revenueDataSchema>;

export const revenueResponseSchema = z.object({ data: revenueDataSchema });
export type RevenueResponse = z.infer<typeof revenueResponseSchema>;

/* ------------------------------------------------------------ mechanic workload */

export const workloadAggregateTotalsSchema = z.object({
  labourLineCount: z.number().int().nonnegative(),
  quantity: quantitySchema,
  value: moneySchema,
});
export type WorkloadAggregateTotals = z.infer<typeof workloadAggregateTotalsSchema>;

export const workloadAggregateRowSchema = z.object({
  outlet: reportOutletRefSchema,
  mechanic: z.object({ id: uuidSchema, name: z.string() }).nullable(),
  labourLineCount: z.number().int().positive(),
  quantity: quantitySchema,
  value: moneySchema,
});
export type WorkloadAggregateRow = z.infer<typeof workloadAggregateRowSchema>;

export const mechanicWorkloadAggregateDataSchema = z.object({
  report: z.literal("mechanic-workload"),
  mode: z.literal("aggregate"),
  scope: reportScopeSchema,
  range: reportRangeSchema,
  rows: z.array(workloadAggregateRowSchema),
  totals: workloadAggregateTotalsSchema,
  void: z
    .object({
      rows: z.array(workloadAggregateRowSchema),
      totals: workloadAggregateTotalsSchema,
    })
    .nullable(),
});
export type MechanicWorkloadAggregateData = z.infer<typeof mechanicWorkloadAggregateDataSchema>;

export const mechanicWorkloadSelfRowSchema = z.object({
  invoiceNumber: z.string(),
  transactionDate: timestampSchema,
  description: z.string().nullable(),
  quantity: quantitySchema,
  status: z.enum(["final", "void"]),
});
export type MechanicWorkloadSelfRow = z.infer<typeof mechanicWorkloadSelfRowSchema>;

export const mechanicWorkloadSelfDataSchema = z.object({
  report: z.literal("mechanic-workload"),
  mode: z.literal("self"),
  scope: z.object({
    mode: z.literal("outlet"),
    outlets: z.array(reportOutletRefSchema).length(1),
  }),
  range: reportRangeSchema,
  mechanic: z.object({ id: uuidSchema, name: z.string() }),
  rows: z.array(mechanicWorkloadSelfRowSchema),
  summary: z.object({
    lineCount: z.number().int().nonnegative(),
    quantity: quantitySchema,
  }),
});
export type MechanicWorkloadSelfData = z.infer<typeof mechanicWorkloadSelfDataSchema>;

export const mechanicWorkloadDataSchema = z.union([
  mechanicWorkloadAggregateDataSchema,
  mechanicWorkloadSelfDataSchema,
]);
export type MechanicWorkloadData = z.infer<typeof mechanicWorkloadDataSchema>;

export const mechanicWorkloadResponseSchema = z.object({
  data: mechanicWorkloadDataSchema,
  nextCursor: z.string().optional(),
});
export type MechanicWorkloadResponse = z.infer<typeof mechanicWorkloadResponseSchema>;

/* ------------------------------------------------------------------------ stock */

export const stockReportSummarySchema = z.object({
  partCount: z.number().int().nonnegative(),
  lowStockCount: z.number().int().nonnegative(),
});
export type StockReportSummary = z.infer<typeof stockReportSummarySchema>;

export const stockReportPartSchema = z.object({
  id: uuidSchema,
  sku: z.string(),
  name: z.string(),
  unit: z.string(),
});

export const stockOnHandOutletRowSchema = z.object({
  outlet: reportOutletRefSchema,
  part: stockReportPartSchema,
  quantityOnHand: stockQuantitySchema,
  minimumQuantity: quantitySchema,
  lowStock: z.boolean(),
});
export type StockOnHandOutletRow = z.infer<typeof stockOnHandOutletRowSchema>;

const stockOnHandOutletDataSchema = z.object({
  mode: z.literal("outlet"),
  report: z.literal("stock"),
  view: z.literal("on-hand"),
  scope: z.object({
    mode: z.literal("outlet"),
    outlets: z.array(reportOutletRefSchema).length(1),
  }),
  range: reportRangeSchema,
  summary: stockReportSummarySchema,
  rows: z.array(stockOnHandOutletRowSchema),
});

const stockOnHandConsolidatedDataSchema = z.object({
  mode: z.literal("consolidated"),
  report: z.literal("stock"),
  view: z.literal("on-hand"),
  scope: z.object({
    mode: z.literal("consolidated"),
    outlets: z.array(reportOutletRefSchema).min(1),
  }),
  range: reportRangeSchema,
  outlets: z.array(
    z.object({
      outlet: reportOutletRefSchema,
      partCount: z.number().int().nonnegative(),
      lowStockCount: z.number().int().nonnegative(),
    }),
  ),
  totals: stockReportSummarySchema,
});

export const stockMovementReportRowSchema = z.object({
  id: uuidSchema,
  part: stockReportPartSchema,
  type: z.enum(["opening", "sale", "void", "receipt", "adjustment", "transfer"]),
  quantityDelta: z.string().regex(/^-?(0|[1-9]\d{0,10})(\.\d{1,3})?$/),
  unitCost: moneySchema,
  referenceType: z.string().nullable(),
  referenceId: uuidSchema.nullable(),
  createdAt: timestampSchema,
});
export type StockMovementReportRow = z.infer<typeof stockMovementReportRowSchema>;

const stockMovementsDataSchema = z.object({
  mode: z.literal("outlet"),
  report: z.literal("stock"),
  view: z.literal("movements"),
  scope: z.object({
    mode: z.literal("outlet"),
    outlets: z.array(reportOutletRefSchema).length(1),
  }),
  range: reportRangeSchema,
  rows: z.array(stockMovementReportRowSchema),
});

export const stockReportDataSchema = z.union([
  stockOnHandOutletDataSchema,
  stockOnHandConsolidatedDataSchema,
  stockMovementsDataSchema,
]);
export type StockReportData = z.infer<typeof stockReportDataSchema>;

export const stockReportResponseSchema = z.object({
  data: stockReportDataSchema,
  nextCursor: z.string().optional(),
});
export type StockReportResponse = z.infer<typeof stockReportResponseSchema>;

/* --------------------------------------------------------------- payables aging */

export const payablesAgingOutletSummarySchema = z.object({
  outlet: reportOutletRefSchema,
  totalPayables: z.number().int().nonnegative(),
  totalOutstanding: moneySchema,
  buckets: z.array(agingBucketSummarySchema).length(5),
});
export type PayablesAgingOutletSummary = z.infer<typeof payablesAgingOutletSummarySchema>;

export const payablesAgingSingleDataSchema = z.object({
  report: z.literal("payables-aging"),
  scope: z.object({
    mode: z.literal("outlet"),
    outlets: z.array(reportOutletRefSchema).length(1),
  }),
  asOf: z.iso.date(),
  currency: z.literal("IDR"),
  totalPayables: z.number().int().nonnegative(),
  totalOutstanding: moneySchema,
  buckets: z.array(agingBucketSummarySchema).length(5),
  payables: z.array(payableListItemSchema),
});
export type PayablesAgingSingleData = z.infer<typeof payablesAgingSingleDataSchema>;

export const payablesAgingConsolidatedDataSchema = z.object({
  report: z.literal("payables-aging"),
  scope: z.object({
    mode: z.literal("consolidated"),
    outlets: z.array(reportOutletRefSchema).min(1),
  }),
  asOf: z.iso.date(),
  currency: z.literal("IDR"),
  outlets: z.array(payablesAgingOutletSummarySchema),
  totals: z.object({
    totalPayables: z.number().int().nonnegative(),
    totalOutstanding: moneySchema,
    buckets: z.array(agingBucketSummarySchema).length(5),
  }),
});
export type PayablesAgingConsolidatedData = z.infer<typeof payablesAgingConsolidatedDataSchema>;

export const payablesAgingSingleResponseSchema = z.object({
  data: payablesAgingSingleDataSchema,
  nextCursor: z.string().optional(),
});
export const payablesAgingConsolidatedResponseSchema = z.object({
  data: payablesAgingConsolidatedDataSchema,
});
export const payablesAgingReportResponseSchema = z.union([
  payablesAgingSingleResponseSchema,
  payablesAgingConsolidatedResponseSchema,
]);
export type PayablesAgingReportResponse = z.infer<typeof payablesAgingReportResponseSchema>;

/* --------------------------------------------------------------------- void log */

export const voidLogRowSchema = z.object({
  outlet: reportOutletRefSchema,
  transactionId: uuidSchema,
  invoiceNumber: z.string(),
  transactionDate: timestampSchema,
  voidedAt: timestampSchema,
  voidedBy: z.object({ id: uuidSchema, name: z.string() }),
  reason: z.string(),
  total: moneySchema,
  refund: z
    .object({
      method: paymentMethodSchema,
      reference: z.string(),
      amount: moneySchema,
    })
    .nullable(),
});
export type VoidLogRow = z.infer<typeof voidLogRowSchema>;

export const voidLogDataSchema = z.object({
  report: z.literal("void-log"),
  scope: reportScopeSchema,
  range: reportRangeSchema,
  rows: z.array(voidLogRowSchema),
  totals: z.object({
    count: z.number().int().nonnegative(),
    total: moneySchema,
    refunded: moneySchema,
  }),
});
export type VoidLogData = z.infer<typeof voidLogDataSchema>;

export const voidLogResponseSchema = z.object({
  data: voidLogDataSchema,
  nextCursor: z.string().optional(),
});
export type VoidLogResponse = z.infer<typeof voidLogResponseSchema>;

export const reportResponseSchemas = {
  "daily-sales": dailySalesResponseSchema,
  revenue: revenueResponseSchema,
  "mechanic-workload": mechanicWorkloadResponseSchema,
  stock: stockReportResponseSchema,
  "payables-aging": payablesAgingReportResponseSchema,
  "void-log": voidLogResponseSchema,
} as const;
