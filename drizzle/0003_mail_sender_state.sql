CREATE TABLE "mail_sender_state" (
	"sender_email" text PRIMARY KEY NOT NULL,
	"broken" boolean DEFAULT false NOT NULL,
	"cooldown_until" timestamp with time zone,
	"last_error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
