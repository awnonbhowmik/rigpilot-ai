CREATE TABLE "auth_account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auth_account_github_identity" UNIQUE("provider_id","account_id"),
	CONSTRAINT "auth_account_github_only" CHECK ("auth_account"."provider_id" = 'github'),
	CONSTRAINT "auth_account_no_credentials" CHECK ("auth_account"."access_token" is null and "auth_account"."refresh_token" is null and "auth_account"."id_token" is null and "auth_account"."password" is null)
);
--> statement-breakpoint
CREATE TABLE "auth_session" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auth_session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "auth_user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean NOT NULL,
	"image" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auth_user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "auth_verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "authorized_owner" (
	"github_id" text PRIMARY KEY NOT NULL,
	"singleton" boolean DEFAULT true NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "authorized_owner_singleton_unique" UNIQUE("singleton"),
	CONSTRAINT "authorized_owner_one_seat" CHECK ("authorized_owner"."singleton" = true),
	CONSTRAINT "authorized_owner_github_id" CHECK ("authorized_owner"."github_id" ~ '^[1-9][0-9]{0,19}$')
);
--> statement-breakpoint
CREATE TABLE "owner_build_offer" (
	"github_id" text NOT NULL,
	"component_id" text NOT NULL,
	"offer" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	CONSTRAINT "owner_build_offer_github_id_component_id_pk" PRIMARY KEY("github_id","component_id")
);
--> statement-breakpoint
CREATE TABLE "retailer_control" (
	"provider" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"preferences" jsonb,
	"cache_seconds" integer DEFAULT 0 NOT NULL,
	"cooldown_until" timestamp with time zone,
	CONSTRAINT "retailer_control_provider" CHECK ("retailer_control"."provider" = 'serpapi'),
	CONSTRAINT "retailer_control_cache_seconds" CHECK ("retailer_control"."cache_seconds" between 0 and 900)
);
--> statement-breakpoint
CREATE TABLE "retailer_reservation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"key" text NOT NULL,
	"stage" text NOT NULL,
	"reserved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "retailer_reservation_stage" CHECK ("retailer_reservation"."stage" in ('shopping','product'))
);
--> statement-breakpoint
CREATE TABLE "retailer_search_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"component_id" text NOT NULL,
	"lease" uuid,
	"lease_until" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"payload" jsonb,
	CONSTRAINT "retailer_search_cache_key" CHECK ("retailer_search_cache"."key" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "retailer_usage_window" (
	"provider" text NOT NULL,
	"period" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"requests" integer NOT NULL,
	CONSTRAINT "retailer_usage_window_provider_period_starts_at_pk" PRIMARY KEY("provider","period","starts_at"),
	CONSTRAINT "retailer_usage_window_period" CHECK ("retailer_usage_window"."period" in ('hour','month')),
	CONSTRAINT "retailer_usage_window_requests" CHECK ("retailer_usage_window"."requests" between 0 and 200)
);
--> statement-breakpoint
ALTER TABLE "auth_account" ADD CONSTRAINT "auth_account_account_id_authorized_owner_github_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_account" ADD CONSTRAINT "auth_account_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_session" ADD CONSTRAINT "auth_session_user_id_auth_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_build_offer" ADD CONSTRAINT "owner_build_offer_github_id_authorized_owner_github_id_fk" FOREIGN KEY ("github_id") REFERENCES "public"."authorized_owner"("github_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_reservation" ADD CONSTRAINT "retailer_reservation_provider_retailer_control_provider_fk" FOREIGN KEY ("provider") REFERENCES "public"."retailer_control"("provider") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_search_cache" ADD CONSTRAINT "retailer_search_cache_component_id_catalog_components_id_fk" FOREIGN KEY ("component_id") REFERENCES "public"."catalog_components"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retailer_usage_window" ADD CONSTRAINT "retailer_usage_window_provider_retailer_control_provider_fk" FOREIGN KEY ("provider") REFERENCES "public"."retailer_control"("provider") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_account_user_idx" ON "auth_account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_session_user_idx" ON "auth_session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_session_expiry_idx" ON "auth_session" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "auth_verification_identifier_idx" ON "auth_verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "owner_build_offer_expires_idx" ON "owner_build_offer" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "retailer_reservation_provider_idx" ON "retailer_reservation" USING btree ("provider","reserved_at");--> statement-breakpoint
CREATE INDEX "retailer_search_cache_lease_idx" ON "retailer_search_cache" USING btree ("lease_until");--> statement-breakpoint
CREATE INDEX "retailer_search_cache_expiry_idx" ON "retailer_search_cache" USING btree ("expires_at");
--> statement-breakpoint
INSERT INTO "retailer_control" ("provider") VALUES ('serpapi');
