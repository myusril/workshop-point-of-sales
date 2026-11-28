-- 0004_p1_outlet_ownership
--
-- P1 of ADR-0002: customers and vehicles become outlet-owned, the plate
-- uniqueness key becomes (outlet_id, normalized_plate), and a non-null
-- customer/vehicle reference on a vehicle or order must point at a record of
-- the same outlet (composite foreign keys).
--
-- Fail-closed preflight: legacy customers/vehicles have no outlet, and this
-- migration deliberately does not invent one, delete rows, or backfill. A
-- non-empty dataset aborts before any DDL runs; resetting and reseeding is P2
-- (ADR-0002 §7). Drizzle applies a migration in one transaction, so a failure
-- leaves the previous schema intact.
--
-- Order matters: the composite foreign keys reference
-- customers(outlet_id, id) and vehicles(outlet_id, id), so those unique
-- constraints are created before the foreign keys that depend on them.
--
-- Down path: this migration is not row-reversible without data loss. Restore
-- the pre-migration backup, or drop the constraints/indexes created below,
-- re-add `vehicles_business_id_normalized_plate_unique` and the three
-- single-column foreign keys, and drop `customers.outlet_id` /
-- `vehicles.outlet_id`. There is no automatic down migration.
--
-- Generated ALTER TABLE block mirrors `src/schema/{customers,orders}.ts` so a
-- later `drizzle-kit generate` reports no drift.

DO $do$
DECLARE
  v_customers bigint;
  v_vehicles bigint;
BEGIN
  SELECT count(*) INTO v_customers FROM public.customers;
  SELECT count(*) INTO v_vehicles FROM public.vehicles;

  IF v_customers > 0 OR v_vehicles > 0 THEN
    RAISE EXCEPTION
      'P1 outlet-ownership migration aborted: public.customers has % row(s) and public.vehicles has % row(s) without outlet ownership. This migration never invents an outlet, deletes rows, or backfills. Reset and reseed the development database as P2 (ADR-0002 section 7), then re-run db:migrate.',
      v_customers,
      v_vehicles
      USING ERRCODE = 'raise_exception';
  END IF;
END
$do$;
--> statement-breakpoint
ALTER TABLE "vehicles" DROP CONSTRAINT "vehicles_business_id_normalized_plate_unique";--> statement-breakpoint
ALTER TABLE "vehicles" DROP CONSTRAINT "vehicles_customer_id_customers_id_fk";
--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT "orders_customer_id_customers_id_fk";
--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT "orders_vehicle_id_vehicles_id_fk";
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "outlet_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "outlet_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_outlet_id_id_unique" UNIQUE("outlet_id","id");--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_outlet_id_id_unique" UNIQUE("outlet_id","id");--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_outlet_id_outlets_id_fk" FOREIGN KEY ("outlet_id") REFERENCES "public"."outlets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_outlet_id_customer_id_customers_fk" FOREIGN KEY ("outlet_id","customer_id") REFERENCES "public"."customers"("outlet_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_outlet_id_customer_id_customers_fk" FOREIGN KEY ("outlet_id","customer_id") REFERENCES "public"."customers"("outlet_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_outlet_id_vehicle_id_vehicles_fk" FOREIGN KEY ("outlet_id","vehicle_id") REFERENCES "public"."vehicles"("outlet_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_outlet_id_phone_idx" ON "customers" USING btree ("outlet_id","phone");--> statement-breakpoint
CREATE INDEX "customers_outlet_id_name_idx" ON "customers" USING btree ("outlet_id","name");--> statement-breakpoint
CREATE INDEX "vehicles_outlet_id_customer_id_idx" ON "vehicles" USING btree ("outlet_id","customer_id");--> statement-breakpoint
CREATE INDEX "orders_outlet_id_customer_id_idx" ON "orders" USING btree ("outlet_id","customer_id");--> statement-breakpoint
CREATE INDEX "orders_outlet_id_vehicle_id_idx" ON "orders" USING btree ("outlet_id","vehicle_id");--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_outlet_id_normalized_plate_unique" UNIQUE("outlet_id","normalized_plate");
