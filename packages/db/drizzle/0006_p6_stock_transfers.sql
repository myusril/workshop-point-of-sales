-- 0006_p6_stock_transfers
--
-- P6 of ADR-0002 §5: the manual transfer document and its ledger guards.
--
-- The `stock_transfers` table is append-only (SELECT/INSERT grant plus a
-- trigger) and holds one Owner/Admin decision. Ledger linkage is
-- `stock_ledger.source_id = stock_transfers.id` with
-- `source_ref = stock_transfers.code` on both legs.
--
-- Safety note: 0005 adds the P6 enum labels. This migration runs in the same
-- transaction on a fresh database, so every constraint compares the enum as
-- text (`::text`) and never feeds a new label to the enum input function.
-- That is what makes the fresh migration legal; do not "simplify" these casts.
--
-- A trigger verifies, at insert time, that both outlets and products belong to
-- the row's business, each product belongs to its outlet, and the destination
-- outlet and product are active. Ordinary foreign keys cover existence; the
-- trigger covers the cross-column business/outlet mapping that a CHECK cannot
-- express.
--
-- Down path: drop the stock_transfers table and its triggers, drop the three
-- stock_ledger transfer checks, and restore the pre-migration backup if a
-- transfer ever posted. There is no row-reversible down migration.

CREATE TABLE "stock_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"code" text NOT NULL,
	"source_outlet_id" uuid NOT NULL,
	"destination_outlet_id" uuid NOT NULL,
	"source_product_id" uuid NOT NULL,
	"destination_product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"reason" text NOT NULL,
	"reference" text,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_transfers_business_source_actor_key_unique" UNIQUE("business_id","source_outlet_id","created_by","idempotency_key"),
	CONSTRAINT "stock_transfers_business_code_unique" UNIQUE("business_id","code"),
	CONSTRAINT "stock_transfers_quantity_positive" CHECK ("stock_transfers"."quantity" > 0),
	CONSTRAINT "stock_transfers_outlets_differ" CHECK ("stock_transfers"."source_outlet_id" <> "stock_transfers"."destination_outlet_id"),
	CONSTRAINT "stock_transfers_reason_length" CHECK (length(btrim("stock_transfers"."reason")) between 3 and 200),
	CONSTRAINT "stock_transfers_reference_length" CHECK ("stock_transfers"."reference" is null or length(btrim("stock_transfers"."reference")) between 1 and 100),
	CONSTRAINT "stock_transfers_request_hash_sha256_hex" CHECK ("stock_transfers"."request_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "stock_transfers_idempotency_key_length" CHECK (length(btrim("stock_transfers"."idempotency_key")) between 8 and 128)
);
--> statement-breakpoint
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_source_outlet_id_outlets_id_fk" FOREIGN KEY ("source_outlet_id") REFERENCES "public"."outlets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_destination_outlet_id_outlets_id_fk" FOREIGN KEY ("destination_outlet_id") REFERENCES "public"."outlets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_source_product_id_products_id_fk" FOREIGN KEY ("source_product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_destination_product_id_products_id_fk" FOREIGN KEY ("destination_product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stock_transfers_business_id_created_at_idx" ON "stock_transfers" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_transfers_source_outlet_id_created_at_idx" ON "stock_transfers" USING btree ("source_outlet_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_transfers_destination_outlet_id_created_at_idx" ON "stock_transfers" USING btree ("destination_outlet_id","created_at");--> statement-breakpoint
CREATE INDEX "stock_transfers_business_id_idempotency_key_idx" ON "stock_transfers" USING btree ("business_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "stock_transfers_source_product_id_idx" ON "stock_transfers" USING btree ("source_product_id");--> statement-breakpoint
CREATE INDEX "stock_transfers_destination_product_id_idx" ON "stock_transfers" USING btree ("destination_product_id");--> statement-breakpoint
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_transfer_source_matches" CHECK ("stock_ledger"."entry_type"::text not in ('TRANSFER_OUT', 'TRANSFER_IN') or ("stock_ledger"."source_type"::text = 'TRANSFER' and "stock_ledger"."source_id" is not null and "stock_ledger"."order_line_id" is null and "stock_ledger"."override" = false));--> statement-breakpoint
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_transfer_direction" CHECK (("stock_ledger"."entry_type"::text <> 'TRANSFER_OUT' or "stock_ledger"."quantity_after" < "stock_ledger"."quantity_before") and ("stock_ledger"."entry_type"::text <> 'TRANSFER_IN' or "stock_ledger"."quantity_after" > "stock_ledger"."quantity_before"));--> statement-breakpoint
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_transfer_source_type_matches" CHECK ("stock_ledger"."source_type"::text <> 'TRANSFER' or "stock_ledger"."entry_type"::text in ('TRANSFER_OUT', 'TRANSFER_IN'));--> statement-breakpoint
-- Append-only document: the application may read and insert, never update or
-- delete. A transfer is corrected only by a new, separately authorized action.
GRANT SELECT, INSERT ON TABLE public.stock_transfers TO app_rw;--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.validate_stock_transfer_refs()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  v_source_outlet_business uuid;
  v_destination_outlet_business uuid;
  v_destination_outlet_active boolean;
  v_source_product_business uuid;
  v_source_product_outlet uuid;
  v_source_product_deleted timestamptz;
  v_destination_product_business uuid;
  v_destination_product_outlet uuid;
  v_destination_product_active boolean;
  v_destination_product_deleted timestamptz;
BEGIN
  SELECT business_id
    INTO v_source_outlet_business
    FROM public.outlets
   WHERE id = NEW.source_outlet_id;

  SELECT business_id, is_active
    INTO v_destination_outlet_business, v_destination_outlet_active
    FROM public.outlets
   WHERE id = NEW.destination_outlet_id;

  IF v_source_outlet_business IS DISTINCT FROM NEW.business_id THEN
    RAISE EXCEPTION 'stock transfer source outlet is outside the transfer business'
      USING ERRCODE = 'raise_exception';
  END IF;

  IF v_destination_outlet_business IS DISTINCT FROM NEW.business_id THEN
    RAISE EXCEPTION 'stock transfer destination outlet is outside the transfer business'
      USING ERRCODE = 'raise_exception';
  END IF;

  IF v_destination_outlet_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'stock transfer destination outlet must be active'
      USING ERRCODE = 'raise_exception';
  END IF;

  SELECT business_id, outlet_id, deleted_at
    INTO v_source_product_business, v_source_product_outlet, v_source_product_deleted
    FROM public.products
   WHERE id = NEW.source_product_id;

  IF v_source_product_business IS DISTINCT FROM NEW.business_id
     OR v_source_product_outlet IS DISTINCT FROM NEW.source_outlet_id
     OR v_source_product_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'stock transfer source product must exist in the source outlet'
      USING ERRCODE = 'raise_exception';
  END IF;

  SELECT business_id, outlet_id, is_active, deleted_at
    INTO v_destination_product_business, v_destination_product_outlet,
         v_destination_product_active, v_destination_product_deleted
    FROM public.products
   WHERE id = NEW.destination_product_id;

  IF v_destination_product_business IS DISTINCT FROM NEW.business_id
     OR v_destination_product_outlet IS DISTINCT FROM NEW.destination_outlet_id
     OR v_destination_product_active IS DISTINCT FROM true
     OR v_destination_product_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'stock transfer destination product must exist and be active in the destination outlet'
      USING ERRCODE = 'raise_exception';
  END IF;

  RETURN NEW;
END
$function$;--> statement-breakpoint
DROP TRIGGER IF EXISTS stock_transfers_reference_guard ON public.stock_transfers;--> statement-breakpoint
CREATE TRIGGER stock_transfers_reference_guard
  BEFORE INSERT ON public.stock_transfers
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_stock_transfer_refs();--> statement-breakpoint
DROP TRIGGER IF EXISTS stock_transfers_append_only_guard ON public.stock_transfers;--> statement-breakpoint
CREATE TRIGGER stock_transfers_append_only_guard
  BEFORE UPDATE OR DELETE ON public.stock_transfers
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_append_only_mutation();