SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE creator_social_accounts ADD COLUMN follower_refresh_attempted_at timestamp;
