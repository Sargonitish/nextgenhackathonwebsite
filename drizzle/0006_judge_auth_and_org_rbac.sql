ALTER TABLE "judges" DROP CONSTRAINT "judges_token_hash_key";--> statement-breakpoint
ALTER TABLE "judges" ALTER COLUMN "token_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "judges" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "judges" ADD COLUMN "status" text DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "judges" ADD COLUMN "organizer_id" text;--> statement-breakpoint
ALTER TABLE "judges" ADD COLUMN "failed_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "judges" ADD COLUMN "lock_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "judges" ADD CONSTRAINT "judges_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "public"."organizers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "judges_token_hash_uidx" ON "judges" USING btree ("token_hash") WHERE "judges"."token_hash" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "judges_event_email_uidx" ON "judges" USING btree ("event_id","email") WHERE "judges"."email" <> '';--> statement-breakpoint
CREATE UNIQUE INDEX "judges_event_organizer_uidx" ON "judges" USING btree ("event_id","organizer_id") WHERE "judges"."organizer_id" IS NOT NULL;