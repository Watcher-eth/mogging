SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE creator_studio_generations
  ALTER COLUMN sprint_id DROP NOT NULL,
  ALTER COLUMN sprint_terms DROP NOT NULL,
  ALTER COLUMN format_id DROP NOT NULL,
  ADD CONSTRAINT creator_studio_generation_campaign_complete CHECK (
    num_nonnulls(sprint_id, sprint_terms, format_id) IN (0, 3)
  );
