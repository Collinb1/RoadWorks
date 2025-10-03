CREATE TABLE "melvin_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_id" varchar(100) NOT NULL,
	"raw_data" jsonb,
	"status" varchar(50) DEFAULT 'pending',
	"notification_id" uuid,
	"reviewed_by_id" varchar,
	"imported_at" timestamp DEFAULT now(),
	"reviewed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "melvin_imports" ADD CONSTRAINT "melvin_imports_notification_id_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."notifications"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "melvin_imports" ADD CONSTRAINT "melvin_imports_reviewed_by_id_users_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;