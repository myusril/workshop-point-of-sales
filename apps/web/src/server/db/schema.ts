import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
};

const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
const quantity = (name: string) => numeric(name, { precision: 14, scale: 3 });

/** Better Auth identity tables (plural model names). */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    isOwner: boolean("is_owner").notNull().default(false),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("users_email_unique").on(table.email),
    check("users_name_not_empty", sql`length(btrim(${table.name})) > 0`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    token: text("token").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("sessions_token_unique").on(table.token),
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("accounts_provider_account_unique").on(table.providerId, table.accountId),
    index("accounts_user_id_idx").on(table.userId),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    ...timestamps,
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

export const outlets = pgTable(
  "outlets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    taxRate: money("tax_rate").notNull().default("11.00"),
    taxInclusive: boolean("tax_inclusive").notNull().default(false),
    receiptHeader: text("receipt_header"),
    receiptFooter: text("receipt_footer"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("outlets_code_unique").on(table.code),
    check("outlets_tax_rate_range", sql`${table.taxRate} >= 0 AND ${table.taxRate} <= 100`),
    check("outlets_code_format", sql`${table.code} ~ '^[A-Z0-9-]{2,32}$'`),
  ],
);

export const outletMemberships = pgTable(
  "outlet_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("outlet_memberships_outlet_user_unique").on(table.outletId, table.userId),
    index("outlet_memberships_user_id_idx").on(table.userId),
    check("outlet_memberships_role_check", sql`${table.role} IN ('admin','cashier','mechanic')`),
  ],
);

export const mechanics = pgTable(
  "mechanics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    phone: text("phone"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (table) => [index("mechanics_outlet_id_idx").on(table.outletId)],
);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    normalizedPhone: text("normalized_phone").notNull(),
    email: text("email"),
    address: text("address"),
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true, mode: "date" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("customers_outlet_phone_unique").on(table.outletId, table.normalizedPhone),
    index("customers_outlet_id_idx").on(table.outletId),
    index("customers_name_idx").on(table.name),
  ],
);

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    plateNumber: text("plate_number").notNull(),
    normalizedPlate: text("normalized_plate").notNull(),
    make: text("make"),
    model: text("model"),
    modelYear: integer("model_year"),
    color: text("color"),
    vin: text("vin"),
    lastOdometer: integer("last_odometer"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("vehicles_outlet_plate_unique").on(table.outletId, table.normalizedPlate),
    index("vehicles_customer_id_idx").on(table.customerId),
  ],
);

export const parts = pgTable(
  "parts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    unit: text("unit").notNull().default("pcs"),
    costPrice: money("cost_price").notNull().default("0.00"),
    sellingPrice: money("selling_price").notNull().default("0.00"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("parts_sku_unique").on(table.sku),
    check("parts_cost_price_non_negative", sql`${table.costPrice} >= 0`),
    check("parts_selling_price_non_negative", sql`${table.sellingPrice} >= 0`),
  ],
);

export const serviceCatalogue = pgTable(
  "service_catalogue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    defaultPrice: money("default_price").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("service_catalogue_name_unique").on(table.name),
    index("service_catalogue_active_sort_idx").on(table.isActive, table.sortOrder, table.name),
    check("service_catalogue_default_price_non_negative", sql`${table.defaultPrice} >= 0`),
  ],
);

export const inventoryStock = pgTable(
  "inventory_stock",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    partId: uuid("part_id")
      .notNull()
      .references(() => parts.id, { onDelete: "restrict" }),
    quantityOnHand: quantity("quantity_on_hand").notNull().default("0"),
    minimumQuantity: quantity("minimum_quantity").notNull().default("0"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("inventory_stock_outlet_part_unique").on(table.outletId, table.partId),
    check("inventory_stock_minimum_non_negative", sql`${table.minimumQuantity} >= 0`),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    partId: uuid("part_id")
      .notNull()
      .references(() => parts.id, { onDelete: "restrict" }),
    type: text("type").notNull(),
    quantityDelta: quantity("quantity_delta").notNull(),
    unitCost: money("unit_cost").notNull().default("0.00"),
    referenceType: text("reference_type"),
    referenceId: uuid("reference_id"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("stock_movements_outlet_part_idx").on(table.outletId, table.partId, table.createdAt),
    check(
      "stock_movements_type_check",
      sql`${table.type} IN ('opening','sale','void','receipt','adjustment','transfer')`,
    ),
    check("stock_movements_delta_non_zero", sql`${table.quantityDelta} <> 0`),
    check("stock_movements_unit_cost_non_negative", sql`${table.unitCost} >= 0`),
  ],
);

export const serviceTransactions = pgTable(
  "service_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id, { onDelete: "restrict" }),
    invoiceNumber: text("invoice_number").notNull(),
    status: text("status").notNull().default("final"),
    paymentStatus: text("payment_status").notNull().default("unpaid"),
    subtotal: money("subtotal").notNull().default("0.00"),
    discountAmount: money("discount_amount").notNull().default("0.00"),
    taxRate: money("tax_rate").notNull().default("0.00"),
    taxInclusive: boolean("tax_inclusive").notNull().default(false),
    taxAmount: money("tax_amount").notNull().default("0.00"),
    total: money("total").notNull().default("0.00"),
    odometer: integer("odometer"),
    notes: text("notes"),
    voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "restrict" }),
    voidReason: text("void_reason"),
    refundMethod: text("refund_method"),
    refundReference: text("refund_reference"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("service_transactions_outlet_invoice_unique").on(
      table.outletId,
      table.invoiceNumber,
    ),
    index("service_transactions_outlet_created_idx").on(table.outletId, table.createdAt),
    index("service_transactions_vehicle_created_idx").on(table.vehicleId, table.createdAt),
    check("service_transactions_status_check", sql`${table.status} IN ('final','void')`),
    check(
      "service_transactions_payment_status_check",
      sql`${table.paymentStatus} IN ('unpaid','partial','paid')`,
    ),
    check(
      "service_transactions_amounts_non_negative",
      sql`${table.subtotal} >= 0 AND ${table.discountAmount} >= 0 AND ${table.taxAmount} >= 0 AND ${table.total} >= 0`,
    ),
    check(
      "service_transactions_void_fields_check",
      sql`${table.status} <> 'void' OR (${table.voidedAt} IS NOT NULL AND ${table.voidReason} IS NOT NULL AND length(btrim(${table.voidReason})) >= 10)`,
    ),
  ],
);

export const serviceTransactionItems = pgTable(
  "service_transaction_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => serviceTransactions.id, { onDelete: "restrict" }),
    lineType: text("line_type").notNull(),
    partId: uuid("part_id").references(() => parts.id, { onDelete: "restrict" }),
    description: text("description"),
    mechanicId: uuid("mechanic_id").references(() => mechanics.id, { onDelete: "restrict" }),
    quantity: quantity("quantity").notNull().default("1"),
    unitPrice: money("unit_price").notNull(),
    unitCost: money("unit_cost"),
    discountAmount: money("discount_amount").notNull().default("0.00"),
    lineTotal: money("line_total").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("service_transaction_items_transaction_idx").on(table.transactionId),
    check("service_transaction_items_line_type_check", sql`${table.lineType} IN ('labour','part')`),
    check("service_transaction_items_quantity_positive", sql`${table.quantity} > 0`),
    check(
      "service_transaction_items_amounts_non_negative",
      sql`${table.unitPrice} >= 0 AND (${table.unitCost} IS NULL OR ${table.unitCost} >= 0) AND ${table.discountAmount} >= 0 AND ${table.lineTotal} >= 0`,
    ),
    check(
      "service_transaction_items_part_shape",
      sql`(${table.lineType} = 'part' AND ${table.partId} IS NOT NULL) OR (${table.lineType} = 'labour' AND ${table.partId} IS NULL)`,
    ),
    check(
      "service_transaction_items_mechanic_labour_only",
      sql`${table.mechanicId} IS NULL OR ${table.lineType} = 'labour'`,
    ),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => serviceTransactions.id, { onDelete: "restrict" }),
    method: text("method").notNull(),
    amount: money("amount").notNull(),
    tenderedAmount: money("tendered_amount"),
    changeAmount: money("change_amount"),
    reference: text("reference"),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("payments_transaction_idx").on(table.transactionId),
    index("payments_outlet_paid_idx").on(table.outletId, table.paidAt),
    check(
      "payments_method_check",
      sql`${table.method} IN ('cash','transfer','qris','debit','credit')`,
    ),
    check("payments_amount_positive", sql`${table.amount} > 0`),
    check(
      "payments_cash_fields_non_negative",
      sql`(${table.tenderedAmount} IS NULL OR ${table.tenderedAmount} >= 0) AND (${table.changeAmount} IS NULL OR ${table.changeAmount} >= 0)`,
    ),
    check(
      "payments_void_actor_check",
      sql`${table.voidedAt} IS NULL OR ${table.voidedBy} IS NOT NULL`,
    ),
  ],
);

export const documentSequences = pgTable(
  "document_sequences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    docType: text("doc_type").notNull(),
    period: text("period").notNull(),
    lastNumber: integer("last_number").notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("document_sequences_outlet_type_period_unique").on(
      table.outletId,
      table.docType,
      table.period,
    ),
    check(
      "document_sequences_doc_type_check",
      sql`${table.docType} IN ('service_invoice','purchase_order')`,
    ),
    check("document_sequences_period_check", sql`${table.period} ~ '^[0-9]{6}$'`),
    check("document_sequences_last_number_non_negative", sql`${table.lastNumber} >= 0`),
  ],
);

export const suppliers = pgTable(
  "suppliers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    notes: text("notes"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("suppliers_outlet_name_unique").on(table.outletId, table.name),
    index("suppliers_outlet_id_idx").on(table.outletId),
  ],
);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    poNumber: text("po_number").notNull(),
    status: text("status").notNull().default("ordered"),
    orderDate: timestamp("order_date", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    total: money("total").notNull().default("0.00"),
    notes: text("notes"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("purchase_orders_outlet_number_unique").on(table.outletId, table.poNumber),
    index("purchase_orders_supplier_idx").on(table.supplierId),
    check(
      "purchase_orders_status_check",
      sql`${table.status} IN ('draft','ordered','partially_received','received','cancelled')`,
    ),
    check("purchase_orders_total_non_negative", sql`${table.total} >= 0`),
  ],
);

export const purchaseOrderLines = pgTable(
  "purchase_order_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    purchaseOrderId: uuid("purchase_order_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "restrict" }),
    partId: uuid("part_id")
      .notNull()
      .references(() => parts.id, { onDelete: "restrict" }),
    quantityOrdered: quantity("quantity_ordered").notNull(),
    quantityReceived: quantity("quantity_received").notNull().default("0"),
    unitCost: money("unit_cost").notNull(),
    lineTotal: money("line_total").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("purchase_order_lines_order_part_unique").on(table.purchaseOrderId, table.partId),
    check("purchase_order_lines_ordered_positive", sql`${table.quantityOrdered} > 0`),
    check(
      "purchase_order_lines_received_range",
      sql`${table.quantityReceived} >= 0 AND ${table.quantityReceived} <= ${table.quantityOrdered}`,
    ),
    check(
      "purchase_order_lines_amounts_non_negative",
      sql`${table.unitCost} >= 0 AND ${table.lineTotal} >= 0`,
    ),
  ],
);

export const goodsReceipts = pgTable(
  "goods_receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    purchaseOrderId: uuid("purchase_order_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "restrict" }),
    receiptNumber: text("receipt_number").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    receivedBy: uuid("received_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("goods_receipts_outlet_number_unique").on(table.outletId, table.receiptNumber),
    index("goods_receipts_order_idx").on(table.purchaseOrderId),
  ],
);

export const goodsReceiptLines = pgTable(
  "goods_receipt_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    goodsReceiptId: uuid("goods_receipt_id")
      .notNull()
      .references(() => goodsReceipts.id, { onDelete: "restrict" }),
    purchaseOrderLineId: uuid("purchase_order_line_id")
      .notNull()
      .references(() => purchaseOrderLines.id, { onDelete: "restrict" }),
    partId: uuid("part_id")
      .notNull()
      .references(() => parts.id, { onDelete: "restrict" }),
    quantityReceived: quantity("quantity_received").notNull(),
    unitCost: money("unit_cost").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("goods_receipt_lines_receipt_idx").on(table.goodsReceiptId),
    index("goods_receipt_lines_order_line_idx").on(table.purchaseOrderLineId),
    check("goods_receipt_lines_quantity_positive", sql`${table.quantityReceived} > 0`),
    check("goods_receipt_lines_unit_cost_non_negative", sql`${table.unitCost} >= 0`),
  ],
);

export const supplierInvoices = pgTable(
  "supplier_invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    purchaseOrderId: uuid("purchase_order_id").references(() => purchaseOrders.id, {
      onDelete: "restrict",
    }),
    invoiceNumber: text("invoice_number").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    total: money("total").notNull(),
    paidAmount: money("paid_amount").notNull().default("0.00"),
    status: text("status").notNull().default("unpaid"),
    notes: text("notes"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("supplier_invoices_outlet_number_unique").on(table.outletId, table.invoiceNumber),
    index("supplier_invoices_due_date_idx").on(table.outletId, table.dueDate),
    index("supplier_invoices_supplier_idx").on(table.supplierId),
    check(
      "supplier_invoices_status_check",
      sql`${table.status} IN ('unpaid','partial','paid','void')`,
    ),
    check(
      "supplier_invoices_amounts_valid",
      sql`${table.total} >= 0 AND ${table.paidAmount} >= 0 AND ${table.paidAmount} <= ${table.total}`,
    ),
  ],
);

export const supplierPayments = pgTable(
  "supplier_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    supplierInvoiceId: uuid("supplier_invoice_id")
      .notNull()
      .references(() => supplierInvoices.id, { onDelete: "restrict" }),
    amount: money("amount").notNull(),
    method: text("method").notNull(),
    reference: text("reference"),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    voidedAt: timestamp("voided_at", { withTimezone: true, mode: "date" }),
    voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("supplier_payments_invoice_idx").on(table.supplierInvoiceId),
    check(
      "supplier_payments_method_check",
      sql`${table.method} IN ('cash','transfer','qris','debit','credit')`,
    ),
    check("supplier_payments_amount_positive", sql`${table.amount} > 0`),
    check(
      "supplier_payments_void_actor_check",
      sql`${table.voidedAt} IS NULL OR ${table.voidedBy} IS NOT NULL`,
    ),
  ],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id").references(() => outlets.id, { onDelete: "restrict" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_events_outlet_created_idx").on(table.outletId, table.createdAt),
    index("audit_events_entity_idx").on(table.entityType, table.entityId),
    check("audit_events_action_not_empty", sql`length(btrim(${table.action})) > 0`),
  ],
);

export const importJobs = pgTable(
  "import_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    outletId: uuid("outlet_id").references(() => outlets.id, { onDelete: "restrict" }),
    type: text("type").notNull(),
    status: text("status").notNull(),
    totalRows: integer("total_rows").notNull().default(0),
    succeededRows: integer("succeeded_rows").notNull().default(0),
    failedRows: integer("failed_rows").notNull().default(0),
    errorSummary: jsonb("error_summary").$type<unknown>(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    ...timestamps,
  },
  (table) => [
    index("import_jobs_outlet_created_idx").on(table.outletId, table.createdAt),
    check("import_jobs_type_check", sql`${table.type} IN ('customers','vehicles','parts')`),
    check("import_jobs_status_check", sql`${table.status} IN ('validated','committed','failed')`),
    check(
      "import_jobs_counts_non_negative",
      sql`${table.totalRows} >= 0 AND ${table.succeededRows} >= 0 AND ${table.failedRows} >= 0`,
    ),
  ],
);

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    endpoint: text("endpoint").notNull(),
    requestHash: text("request_hash").notNull(),
    resultRef: text("result_ref"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("idempotency_keys_user_endpoint_key_unique").on(
      table.userId,
      table.endpoint,
      table.key,
    ),
    index("idempotency_keys_created_idx").on(table.createdAt),
  ],
);

export const schema = {
  users,
  sessions,
  accounts,
  verifications,
  outlets,
  outletMemberships,
  mechanics,
  customers,
  vehicles,
  parts,
  serviceCatalogue,
  inventoryStock,
  stockMovements,
  serviceTransactions,
  serviceTransactionItems,
  payments,
  documentSequences,
  suppliers,
  purchaseOrders,
  purchaseOrderLines,
  goodsReceipts,
  goodsReceiptLines,
  supplierInvoices,
  supplierPayments,
  auditEvents,
  importJobs,
  idempotencyKeys,
};

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Outlet = typeof outlets.$inferSelect;
export type NewOutlet = typeof outlets.$inferInsert;
export type Membership = typeof outletMemberships.$inferSelect;
