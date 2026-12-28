CREATE TABLE "catalog_components" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"specification" jsonb NOT NULL,
	"retrievedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_observations" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"componentId" text NOT NULL,
	"retailerId" text NOT NULL,
	"priceCents" bigint NOT NULL,
	"observedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_usage" (
	"provider" text NOT NULL,
	"periodStartsAt" timestamp with time zone NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "provider_usage_provider_periodStartsAt_pk" PRIMARY KEY("provider","periodStartsAt")
);
--> statement-breakpoint
CREATE TABLE "retailer_offers" (
	"id" text PRIMARY KEY NOT NULL,
	"componentId" text NOT NULL,
	"retailerId" text NOT NULL,
	"priceCents" bigint NOT NULL,
	"details" jsonb NOT NULL,
	"retrievedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_builds" (
	"id" text PRIMARY KEY NOT NULL,
	"configuration" jsonb NOT NULL,
	"updatedAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_componentId_catalog_components_id_fk" FOREIGN KEY ("componentId") REFERENCES "public"."catalog_components"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_offers" ADD CONSTRAINT "retailer_offers_componentId_catalog_components_id_fk" FOREIGN KEY ("componentId") REFERENCES "public"."catalog_components"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "price_observations_lookup_idx" ON "price_observations" USING btree ("componentId","observedAt");--> statement-breakpoint
CREATE INDEX "retailer_offers_component_idx" ON "retailer_offers" USING btree ("componentId");