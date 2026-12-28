CREATE TABLE "catalog_datasets" (
	"provider" text NOT NULL,
	"revision" text NOT NULL,
	"repository" text NOT NULL,
	"license" text NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL,
	CONSTRAINT "catalog_datasets_provider_revision_pk" PRIMARY KEY("provider","revision")
);
--> statement-breakpoint
CREATE TABLE "catalog_import_issues" (
	"run_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"category" text NOT NULL,
	"source_path" text NOT NULL,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	CONSTRAINT "catalog_import_issues_run_id_position_kind_pk" PRIMARY KEY("run_id","position","kind"),
	CONSTRAINT "catalog_import_issues_kind_check" CHECK ("catalog_import_issues"."kind" IN ('duplicate','incomplete','rejected'))
);
--> statement-breakpoint
CREATE TABLE "catalog_import_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"revision" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'running' NOT NULL,
	"summary" jsonb,
	CONSTRAINT "catalog_import_runs_status_check" CHECK ("catalog_import_runs"."status" IN ('running','complete','failed'))
);
--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "provider" text;--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "revision" text;--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "source_ref" text;--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "name_key" text;--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "manufacturer" text;--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "manufacturer_key" text;--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "search_text" text;--> statement-breakpoint
ALTER TABLE "catalog_components" ADD COLUMN "imported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "catalog_import_issues" ADD CONSTRAINT "catalog_import_issues_run_id_catalog_import_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."catalog_import_runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_import_runs" ADD CONSTRAINT "catalog_import_runs_provider_revision_catalog_datasets_provider_revision_fk" FOREIGN KEY ("provider","revision") REFERENCES "public"."catalog_datasets"("provider","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_import_runs_revision_idx" ON "catalog_import_runs" USING btree ("provider","revision","started_at");--> statement-breakpoint
ALTER TABLE "catalog_components" ADD CONSTRAINT "catalog_components_provider_revision_catalog_datasets_provider_revision_fk" FOREIGN KEY ("provider","revision") REFERENCES "public"."catalog_datasets"("provider","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_components_name_idx" ON "catalog_components" USING btree ("provider","revision","name_key","id");--> statement-breakpoint
CREATE INDEX "catalog_components_category_name_idx" ON "catalog_components" USING btree ("provider","revision","kind","name_key","id");--> statement-breakpoint
CREATE INDEX "catalog_components_manufacturer_idx" ON "catalog_components" USING btree ("provider","revision","manufacturer_key","id");--> statement-breakpoint
ALTER TABLE "catalog_components" ADD CONSTRAINT "catalog_components_source_ref_unique" UNIQUE("provider","source_ref");--> statement-breakpoint
ALTER TABLE "catalog_components" ADD CONSTRAINT "catalog_components_kind_check" CHECK ("catalog_components"."kind" IN ('cpu','gpu','motherboard','memory','storage','psu','case','cooling'));--> statement-breakpoint
ALTER TABLE "catalog_components" ADD CONSTRAINT "catalog_components_identity_check" CHECK (("catalog_components"."specification"->>'id' = "catalog_components"."id" and "catalog_components"."specification"->>'kind' = "catalog_components"."kind") IS TRUE);--> statement-breakpoint
ALTER TABLE "catalog_components" ADD CONSTRAINT "catalog_components_provenance_check" CHECK ((
    ("catalog_components"."provider" is null and "catalog_components"."revision" is null and "catalog_components"."source_ref" is null)
    or ("catalog_components"."provider" is not null and "catalog_components"."revision" is not null and "catalog_components"."source_ref" is not null
      and "catalog_components"."name_key" is not null and "catalog_components"."manufacturer_key" is not null and "catalog_components"."search_text" is not null
      and "catalog_components"."imported_at" is not null
      and ("catalog_components"."specification"->'source'->>'provider' = "catalog_components"."provider") IS TRUE
      and ("catalog_components"."specification"->'source'->>'revision' = "catalog_components"."revision") IS TRUE
      and ("catalog_components"."specification"->'source'->>'reference' = "catalog_components"."source_ref") IS TRUE)
  ));