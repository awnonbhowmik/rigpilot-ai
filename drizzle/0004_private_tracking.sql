CREATE TABLE "build_revision" (
	"owner_id" text NOT NULL,
	"build_id" text NOT NULL,
	"revision" integer NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "build_revision_owner_id_build_id_revision_pk" PRIMARY KEY("owner_id","build_id","revision"),
	CONSTRAINT "build_revision_positive" CHECK ("build_revision"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_allocation" (
	"owner_id" text NOT NULL,
	"build_id" text NOT NULL,
	"inventory_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "inventory_allocation_owner_id_build_id_inventory_id_pk" PRIMARY KEY("owner_id","build_id","inventory_id"),
	CONSTRAINT "inventory_allocation_quantity" CHECK ("inventory_allocation"."quantity" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "owner_purchase_adjustment" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"purchase_id" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_purchase_adjustment_owner_id_id_pk" PRIMARY KEY("owner_id","id")
);
--> statement-breakpoint
CREATE TABLE "owner_alert" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"event_key" text NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_alert_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "owner_alert_dedup" UNIQUE("owner_id","event_key")
);
--> statement-breakpoint
CREATE TABLE "owner_inventory" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"purchase_id" uuid,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_inventory_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "owner_inventory_delivery_once" UNIQUE("owner_id","purchase_id"),
	CONSTRAINT "owner_inventory_quantity" CHECK ((("owner_inventory"."data"->>'quantity')::integer between 0 and 100) IS TRUE)
);
--> statement-breakpoint
CREATE TABLE "owner_purchase" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"build_id" text,
	"status" text NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_purchase_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "owner_purchase_status" CHECK ("owner_purchase"."status" in ('planned','ordered','shipped','delivered','installed','returned','cancelled'))
);
--> statement-breakpoint
CREATE TABLE "owner_watch" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"component_key" text NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_watch_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "owner_watch_component" UNIQUE("owner_id","component_key")
);
--> statement-breakpoint
CREATE TABLE "tracking_preference" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"alerts" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "price_observations" ALTER COLUMN "componentId" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "owner_id" text;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "private_id" uuid;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "component_key" text;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "data" jsonb;--> statement-breakpoint
ALTER TABLE "saved_builds" ADD COLUMN "owner_id" text;--> statement-breakpoint
ALTER TABLE "saved_builds" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_builds" ADD CONSTRAINT "saved_builds_owner_identity" UNIQUE("owner_id","id");--> statement-breakpoint
ALTER TABLE "build_revision" ADD CONSTRAINT "build_revision_owner_id_build_id_saved_builds_owner_id_id_fk" FOREIGN KEY ("owner_id","build_id") REFERENCES "public"."saved_builds"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_allocation" ADD CONSTRAINT "inventory_allocation_owner_id_build_id_saved_builds_owner_id_id_fk" FOREIGN KEY ("owner_id","build_id") REFERENCES "public"."saved_builds"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_allocation" ADD CONSTRAINT "inventory_allocation_owner_id_inventory_id_owner_inventory_owner_id_id_fk" FOREIGN KEY ("owner_id","inventory_id") REFERENCES "public"."owner_inventory"("owner_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_purchase_adjustment" ADD CONSTRAINT "owner_purchase_adjustment_owner_id_purchase_id_owner_purchase_owner_id_id_fk" FOREIGN KEY ("owner_id","purchase_id") REFERENCES "public"."owner_purchase"("owner_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_alert" ADD CONSTRAINT "owner_alert_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_inventory" ADD CONSTRAINT "owner_inventory_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_inventory" ADD CONSTRAINT "owner_inventory_owner_id_purchase_id_owner_purchase_owner_id_id_fk" FOREIGN KEY ("owner_id","purchase_id") REFERENCES "public"."owner_purchase"("owner_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_purchase" ADD CONSTRAINT "owner_purchase_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_purchase" ADD CONSTRAINT "owner_purchase_owner_id_build_id_saved_builds_owner_id_id_fk" FOREIGN KEY ("owner_id","build_id") REFERENCES "public"."saved_builds"("owner_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_watch" ADD CONSTRAINT "owner_watch_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracking_preference" ADD CONSTRAINT "tracking_preference_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "inventory_allocation_inventory" ON "inventory_allocation" USING btree ("owner_id","inventory_id");--> statement-breakpoint
CREATE INDEX "owner_purchase_adjustment_purchase" ON "owner_purchase_adjustment" USING btree ("owner_id","purchase_id");--> statement-breakpoint
CREATE INDEX "owner_alert_recent" ON "owner_alert" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE INDEX "owner_purchase_build" ON "owner_purchase" USING btree ("owner_id","build_id");--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_builds" ADD CONSTRAINT "saved_builds_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "price_observations_private_lookup" ON "price_observations" USING btree ("owner_id","component_key","observedAt");--> statement-breakpoint
CREATE INDEX "saved_builds_owner_recent" ON "saved_builds" USING btree ("owner_id","updatedAt");--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_private_identity" UNIQUE("owner_id","private_id");--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_owner_source" CHECK ((
      ("price_observations"."owner_id" IS NULL AND "price_observations"."private_id" IS NULL AND "price_observations"."data" IS NULL AND "price_observations"."componentId" IS NOT NULL)
      OR ("price_observations"."owner_id" IS NOT NULL AND "price_observations"."private_id" IS NOT NULL AND "price_observations"."component_key" IS NOT NULL
        AND ("price_observations"."data"->>'source' = 'owner') IS TRUE)) AND "price_observations"."priceCents" >= 0);--> statement-breakpoint
ALTER TABLE "saved_builds" ADD CONSTRAINT "saved_builds_revision_positive" CHECK ("saved_builds"."revision" > 0);