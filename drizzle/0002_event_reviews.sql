CREATE TABLE "event_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"participant_name" text NOT NULL,
	"participant_email" text NOT NULL,
	"team_id" text DEFAULT '' NOT NULL,
	"team_name" text DEFAULT '' NOT NULL,
	"college" text DEFAULT '' NOT NULL,
	"track" text DEFAULT '' NOT NULL,
	"overall_rating" integer NOT NULL,
	"organization_rating" integer NOT NULL,
	"mentorship_rating" integer NOT NULL,
	"venue_rating" integer NOT NULL,
	"highlights" text DEFAULT '' NOT NULL,
	"improvements" text DEFAULT '' NOT NULL,
	"feedback" text DEFAULT '' NOT NULL,
	"display_feedback" text,
	"allow_public" boolean DEFAULT false NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT 'participant' NOT NULL,
	"edited_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_reviews_event_email_key" UNIQUE("event_id","participant_email")
);
--> statement-breakpoint
ALTER TABLE "event_reviews" ADD CONSTRAINT "event_reviews_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_reviews_event_created_idx" ON "event_reviews" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "event_reviews_event_public_idx" ON "event_reviews" USING btree ("event_id","published","featured");