CREATE TABLE "google_form_sync" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"team_id" text NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_form_sync_event_team_key" UNIQUE("event_id","team_id")
);
--> statement-breakpoint
ALTER TABLE "google_form_sync" ADD CONSTRAINT "google_form_sync_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "google_form_sync_event_idx" ON "google_form_sync" USING btree ("event_id");