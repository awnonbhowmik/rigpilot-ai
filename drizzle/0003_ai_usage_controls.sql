CREATE TABLE "ai_control" (
	"provider" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"cooldown_until" timestamp with time zone,
	CONSTRAINT "ai_control_provider" CHECK ("ai_control"."provider" IN ('gemini'))
);
--> statement-breakpoint
CREATE TABLE "ai_request" (
	"id" uuid PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"digest" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"lease_until" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"reserved_tokens" integer NOT NULL,
	CONSTRAINT "ai_request_reserved_tokens" CHECK ("ai_request"."reserved_tokens" BETWEEN 1 AND 16000),
	CONSTRAINT "ai_request_digest" CHECK (length("ai_request"."digest") = 64)
);
--> statement-breakpoint
ALTER TABLE "ai_request" ADD CONSTRAINT "ai_request_provider_ai_control_provider_fk" FOREIGN KEY ("provider") REFERENCES "public"."ai_control"("provider") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_request_provider_time" ON "ai_request" USING btree ("provider","started_at");--> statement-breakpoint
INSERT INTO "ai_control" ("provider", "enabled") VALUES ('gemini', false);
