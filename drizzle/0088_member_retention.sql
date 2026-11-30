CREATE TABLE IF NOT EXISTS "member_protocol_tasks" (
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "day" text NOT NULL,
  "task_key" text NOT NULL,
  "completed_at" timestamp,
  PRIMARY KEY ("user_id", "day", "task_key")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "member_reminder_preferences" (
  "user_id" text PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "email_enabled" boolean NOT NULL DEFAULT false,
  "timezone" text NOT NULL DEFAULT 'UTC'
);
--> statement-breakpoint
ALTER TABLE "push_devices" ADD COLUMN IF NOT EXISTS "retention_supported" boolean NOT NULL DEFAULT false;
