SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE creator_submissions ADD COLUMN bio_link_check jsonb;
