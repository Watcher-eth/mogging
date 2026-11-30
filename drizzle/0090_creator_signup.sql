ALTER TABLE creator_profiles
  ADD COLUMN signup_required boolean NOT NULL DEFAULT false,
  ADD COLUMN country_code text,
  ADD COLUMN creator_terms_accepted_at timestamp,
  ADD COLUMN creator_terms_version text;
--> statement-breakpoint
ALTER TABLE creator_profiles ALTER COLUMN signup_required SET DEFAULT true;
