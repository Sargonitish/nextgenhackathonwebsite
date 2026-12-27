CREATE TABLE "teammate_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"google_id" text NOT NULL,
	"author_name" text NOT NULL,
	"author_email" text NOT NULL,
	"college" text NOT NULL,
	"role_type" text NOT NULL,
	"team_name" text DEFAULT '' NOT NULL,
	"preferred_track" text DEFAULT '' NOT NULL,
	"skills" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bio" text NOT NULL,
	"contact_info" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teammate_posts_event_email_key" UNIQUE("event_id","author_email")
);
--> statement-breakpoint
CREATE TABLE "waitlist_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"team_name" text NOT NULL,
	"track" text NOT NULL,
	"leader_name" text NOT NULL,
	"leader_email" text NOT NULL,
	"leader_phone" text NOT NULL,
	"college" text NOT NULL,
	"member_count" integer DEFAULT 2 NOT NULL,
	"google_id" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"invite_token_hash" text,
	"invite_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waitlist_entries_event_email_key" UNIQUE("event_id","leader_email")
);
--> statement-breakpoint
ALTER TABLE "teammate_posts" ADD CONSTRAINT "teammate_posts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "teammate_posts_event_active_idx" ON "teammate_posts" USING btree ("event_id","active");--> statement-breakpoint
CREATE INDEX "waitlist_entries_event_status_idx" ON "waitlist_entries" USING btree ("event_id","status");