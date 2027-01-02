ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "publish_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "certificates" ADD COLUMN IF NOT EXISTS "award_label" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "project_votes" (
  "id" text PRIMARY KEY NOT NULL,
  "event_id" text NOT NULL,
  "submission_id" text NOT NULL,
  "team_record_id" text NOT NULL,
  "voter_email" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "project_votes_event_voter_key" UNIQUE("event_id","voter_email")
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "project_votes" ADD CONSTRAINT "project_votes_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "project_votes" ADD CONSTRAINT "project_votes_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "public"."project_submissions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_votes_event_submission_idx" ON "project_votes" USING btree ("event_id","submission_id");
