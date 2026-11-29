import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth.ts";
import { products } from "./catalog.ts";
import { uuidPrimaryKey } from "./columns.ts";
import { businesses, outlets } from "./tenancy.ts";

/**
 * Manual inter-outlet stock transfer (ADR-0002 §5, BR-013).
 *
 * One row is one Owner/Admin decision. The two stock-ledger legs are separate
 * append-only rows that share `stock_ledger.source_id = stock_transfers.id`
 * and `source_ref = stock_transfers.code`. A transfer never creates an order,
 * line, payment, refund, tax, discount, or revenue row.
 *
 * Idempotency is scoped to business + source outlet + actor + key: a different
 * actor or outlet can never retrieve another transfer's row from this table.
 * The request hash makes a same-scope replay with different content a conflict.
 *
 * A database trigger added by the migration verifies that both outlets and
 * products belong to the row's business, that each product belongs to its
 * outlet, that the destination outlet/product is active, and that the source
 * outlet is allowed. The table is append-only (grants + trigger).
 */
export const stockTransfers = pgTable(
  "stock_transfers",
  {
    id: uuidPrimaryKey(),
    businessId: uuid("business_id").notNull(),
    /** Human-readable shared ledger reference, e.g. `TRF-AB12CD34`. */
    code: text("code").notNull(),
    sourceOutletId: uuid("source_outlet_id").notNull(),
    destinationOutletId: uuid("destination_outlet_id").notNull(),
    sourceProductId: uuid("source_product_id").notNull(),
    destinationProductId: uuid("destination_product_id").notNull(),
    quantity: integer("quantity").notNull(),
    reason: text("reason").notNull(),
    reference: text("reference"),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "stock_transfers_business_id_businesses_id_fk",
      columns: [t.businessId],
      foreignColumns: [businesses.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "stock_transfers_source_outlet_id_outlets_id_fk",
      columns: [t.sourceOutletId],
      foreignColumns: [outlets.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "stock_transfers_destination_outlet_id_outlets_id_fk",
      columns: [t.destinationOutletId],
      foreignColumns: [outlets.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "stock_transfers_source_product_id_products_id_fk",
      columns: [t.sourceProductId],
      foreignColumns: [products.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "stock_transfers_destination_product_id_products_id_fk",
      columns: [t.destinationProductId],
      foreignColumns: [products.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "stock_transfers_created_by_user_id_fk",
      columns: [t.createdBy],
      foreignColumns: [user.id],
    }).onDelete("restrict"),
    check("stock_transfers_quantity_positive", sql`${t.quantity} > 0`),
    check(
      "stock_transfers_outlets_differ",
      sql`${t.sourceOutletId} <> ${t.destinationOutletId}`,
    ),
    check(
      "stock_transfers_reason_length",
      sql`length(btrim(${t.reason})) between 3 and 200`,
    ),
    check(
      "stock_transfers_reference_length",
      sql`${t.reference} is null or length(btrim(${t.reference})) between 1 and 100`,
    ),
    check(
      "stock_transfers_request_hash_sha256_hex",
      sql`${t.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "stock_transfers_idempotency_key_length",
      sql`length(btrim(${t.idempotencyKey})) between 8 and 128`,
    ),
    unique("stock_transfers_business_source_actor_key_unique").on(
      t.businessId,
      t.sourceOutletId,
      t.createdBy,
      t.idempotencyKey,
    ),
    unique("stock_transfers_business_code_unique").on(t.businessId, t.code),
    index("stock_transfers_business_id_created_at_idx").on(
      t.businessId,
      t.createdAt,
    ),
    index("stock_transfers_source_outlet_id_created_at_idx").on(
      t.sourceOutletId,
      t.createdAt,
    ),
    index("stock_transfers_destination_outlet_id_created_at_idx").on(
      t.destinationOutletId,
      t.createdAt,
    ),
    index("stock_transfers_business_id_idempotency_key_idx").on(
      t.businessId,
      t.idempotencyKey,
    ),
    index("stock_transfers_source_product_id_idx").on(t.sourceProductId),
    index("stock_transfers_destination_product_id_idx").on(
      t.destinationProductId,
    ),
  ],
);
