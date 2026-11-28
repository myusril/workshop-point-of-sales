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
import { timestamps, uuidPrimaryKey } from "./columns.ts";
import { businesses, outlets } from "./tenancy.ts";

/**
 * Customers are outlet-owned (ADR-0002): `outlet_id` is the ownership
 * boundary, `business_id` keeps the installation scoping. The same person at
 * two outlets is two rows with independent history.
 */
export const customers = pgTable(
  "customers",
  {
    id: uuidPrimaryKey(),
    businessId: uuid("business_id").notNull(),
    outletId: uuid("outlet_id").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    address: text("address"),
    notes: text("notes"),
    anonymizedAt: timestamp("anonymized_at", { withTimezone: true, mode: "date" }),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    foreignKey({
      name: "customers_business_id_businesses_id_fk",
      columns: [t.businessId],
      foreignColumns: [businesses.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "customers_outlet_id_outlets_id_fk",
      columns: [t.outletId],
      foreignColumns: [outlets.id],
    }).onDelete("restrict"),
    // Composite foreign-key target for outlet-owned child rows (vehicles,
    // orders): a child row can only point at a customer of its own outlet.
    unique("customers_outlet_id_id_unique").on(t.outletId, t.id),
    index("customers_business_id_phone_idx").on(t.businessId, t.phone),
    index("customers_business_id_name_idx").on(t.businessId, t.name),
    index("customers_outlet_id_phone_idx").on(t.outletId, t.phone),
    index("customers_outlet_id_name_idx").on(t.outletId, t.name),
  ],
);

/**
 * Vehicles are keyed by normalized plate: uppercase A-Z/0-9 only, whitespace
 * stripped, unique per outlet (ADR-0002 amends BR-006). The same plate may
 * exist at two outlets as two independent records.
 */
export const vehicles = pgTable(
  "vehicles",
  {
    id: uuidPrimaryKey(),
    businessId: uuid("business_id").notNull(),
    outletId: uuid("outlet_id").notNull(),
    customerId: uuid("customer_id").notNull(),
    normalizedPlate: text("normalized_plate").notNull(),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    year: integer("year"),
    color: text("color"),
    odometer: integer("odometer"),
    vin: text("vin"),
    notes: text("notes"),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    foreignKey({
      name: "vehicles_business_id_businesses_id_fk",
      columns: [t.businessId],
      foreignColumns: [businesses.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "vehicles_outlet_id_outlets_id_fk",
      columns: [t.outletId],
      foreignColumns: [outlets.id],
    }).onDelete("restrict"),
    // The customer must belong to the vehicle's outlet. Composite keys are
    // MATCH SIMPLE, so a nullable customer would be allowed; this column is
    // NOT NULL.
    foreignKey({
      name: "vehicles_outlet_id_customer_id_customers_fk",
      columns: [t.outletId, t.customerId],
      foreignColumns: [customers.outletId, customers.id],
    }).onDelete("restrict"),
    check(
      "vehicles_normalized_plate_format",
      sql`${t.normalizedPlate} ~ '^[A-Z0-9]+$'`,
    ),
    check(
      "vehicles_year_range",
      sql`${t.year} is null or (${t.year} >= 1886 and ${t.year} <= 2200)`,
    ),
    check(
      "vehicles_odometer_non_negative",
      sql`${t.odometer} is null or ${t.odometer} >= 0`,
    ),
    unique("vehicles_outlet_id_normalized_plate_unique").on(
      t.outletId,
      t.normalizedPlate,
    ),
    // Composite foreign-key target for outlet-owned orders.
    unique("vehicles_outlet_id_id_unique").on(t.outletId, t.id),
    index("vehicles_customer_id_idx").on(t.customerId),
    index("vehicles_outlet_id_customer_id_idx").on(t.outletId, t.customerId),
  ],
);
