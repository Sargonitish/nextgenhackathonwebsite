CREATE TABLE "distribution_redemptions" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"team_record_id" text NOT NULL,
	"checkpoint_key" text NOT NULL,
	"redeemed_count" integer DEFAULT 1 NOT NULL,
	"redeemed_by_id" text NOT NULL,
	"redeemed_by_name" text NOT NULL,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "distribution_redemptions_event_team_key" UNIQUE("event_id","team_record_id","checkpoint_key")
);
--> statement-breakpoint
CREATE TABLE "help_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"team_record_id" text NOT NULL,
	"team_id" text NOT NULL,
	"team_name" text NOT NULL,
	"table_number" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"claimed_by_id" text,
	"claimed_by_name" text,
	"claimed_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "table_number" text;--> statement-breakpoint
ALTER TABLE "distribution_redemptions" ADD CONSTRAINT "distribution_redemptions_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_redemptions" ADD CONSTRAINT "distribution_redemptions_team_record_id_fkey" FOREIGN KEY ("team_record_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_tickets" ADD CONSTRAINT "help_tickets_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_tickets" ADD CONSTRAINT "help_tickets_team_record_id_fkey" FOREIGN KEY ("team_record_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "distribution_redemptions_event_idx" ON "distribution_redemptions" USING btree ("event_id","checkpoint_key");--> statement-breakpoint
CREATE INDEX "help_tickets_event_status_idx" ON "help_tickets" USING btree ("event_id","status");