CREATE TABLE "benchmark_aggregate" (
	"id" text PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"component_id" text NOT NULL,
	"identity_key" text NOT NULL,
	"suite" text NOT NULL,
	"suite_version" text NOT NULL,
	"test" text NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "benchmark_open_evidence" CHECK (("benchmark_aggregate"."data"->'source'->>'license' = 'CC0-1.0' AND "benchmark_aggregate"."data"->'evidence'->>'classification' = 'community') IS TRUE)
);
--> statement-breakpoint
CREATE TABLE "benchmark_dataset" (
	"id" text PRIMARY KEY NOT NULL,
	"license" text NOT NULL,
	"manifest" jsonb NOT NULL,
	CONSTRAINT "benchmark_dataset_open_license" CHECK ("benchmark_dataset"."license" = 'CC0-1.0')
);
--> statement-breakpoint
CREATE TABLE "benchmark_import" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"report" jsonb NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_energy" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_energy_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "energy_revision_positive" CHECK ("owner_energy"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "owner_ownership" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_ownership_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "ownership_revision_positive" CHECK ("owner_ownership"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "owner_system" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"build_id" text,
	"data" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_system_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "system_revision_positive" CHECK ("owner_system"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "owner_system_inventory" (
	"owner_id" text NOT NULL,
	"system_id" uuid NOT NULL,
	"inventory_id" uuid NOT NULL,
	CONSTRAINT "owner_system_inventory_owner_id_inventory_id_pk" PRIMARY KEY("owner_id","inventory_id")
);
--> statement-breakpoint
CREATE TABLE "personal_benchmark" (
	"owner_id" text NOT NULL,
	"id" uuid NOT NULL,
	"system_id" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personal_benchmark_owner_id_id_pk" PRIMARY KEY("owner_id","id"),
	CONSTRAINT "personal_benchmark_source" CHECK (("personal_benchmark"."data"->'source'->>'mode' = 'user' AND "personal_benchmark"."data"->'evidence'->>'classification' IN ('owner-measured','owner-estimate')) IS TRUE)
);
--> statement-breakpoint
ALTER TABLE "benchmark_aggregate" ADD CONSTRAINT "benchmark_aggregate_dataset_id_benchmark_dataset_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."benchmark_dataset"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benchmark_import" ADD CONSTRAINT "benchmark_import_dataset_id_benchmark_dataset_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."benchmark_dataset"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_energy" ADD CONSTRAINT "owner_energy_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_ownership" ADD CONSTRAINT "owner_ownership_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_system" ADD CONSTRAINT "owner_system_owner_id_authorized_owner_github_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_system" ADD CONSTRAINT "system_saved_build" FOREIGN KEY ("owner_id","build_id") REFERENCES "public"."saved_builds"("owner_id","id") ON DELETE SET NULL ("build_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_system_inventory" ADD CONSTRAINT "system_inventory_system" FOREIGN KEY ("owner_id","system_id") REFERENCES "public"."owner_system"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_system_inventory" ADD CONSTRAINT "system_inventory_stock" FOREIGN KEY ("owner_id","inventory_id") REFERENCES "public"."owner_inventory"("owner_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_benchmark" ADD CONSTRAINT "personal_benchmark_system" FOREIGN KEY ("owner_id","system_id") REFERENCES "public"."owner_system"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "benchmark_by_component" ON "benchmark_aggregate" USING btree ("component_id","suite","suite_version","test");--> statement-breakpoint
CREATE INDEX "benchmark_by_identity" ON "benchmark_aggregate" USING btree ("identity_key","suite","suite_version");--> statement-breakpoint
CREATE INDEX "personal_benchmark_by_system" ON "personal_benchmark" USING btree ("owner_id","system_id","created_at");