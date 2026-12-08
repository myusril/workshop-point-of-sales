CREATE TABLE "service_catalogue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"default_price" numeric(14, 2) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_catalogue_default_price_non_negative" CHECK ("service_catalogue"."default_price" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "service_catalogue_name_unique" ON "service_catalogue" USING btree ("name");--> statement-breakpoint
CREATE INDEX "service_catalogue_active_sort_idx" ON "service_catalogue" USING btree ("is_active","sort_order","name");