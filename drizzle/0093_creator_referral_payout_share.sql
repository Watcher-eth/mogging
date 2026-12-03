ALTER TABLE creator_referral_links ADD COLUMN payout_share_percent integer NOT NULL DEFAULT 0
  CONSTRAINT creator_referral_links_payout_share CHECK (payout_share_percent BETWEEN 0 AND 99);
ALTER TABLE creator_referrals ADD COLUMN payout_share_percent integer NOT NULL DEFAULT 0
  CONSTRAINT creator_referrals_payout_share CHECK (payout_share_percent BETWEEN 0 AND 99);
ALTER TABLE creator_submissions ADD COLUMN referral_share_percent integer NOT NULL DEFAULT 0
  CONSTRAINT creator_submissions_referral_share CHECK (referral_share_percent BETWEEN 0 AND 99);
ALTER TABLE creator_referral_awards DROP CONSTRAINT IF EXISTS creator_referral_awards_slot_check,
  DROP CONSTRAINT IF EXISTS creator_referral_awards_slot_range,
  ADD CONSTRAINT creator_referral_awards_slot_range CHECK (slot >= 1);
--> statement-breakpoint
CREATE FUNCTION snapshot_creator_post_referral_share() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR (OLD.is_draft AND NOT NEW.is_draft) THEN
    NEW.referral_share_percent := coalesce((
      SELECT payout_share_percent FROM creator_referrals WHERE invitee_id = NEW.creator_profile_id
    ), 0);
  ELSE
    NEW.referral_share_percent := OLD.referral_share_percent;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER creator_post_referral_share
BEFORE INSERT OR UPDATE OF is_draft, referral_share_percent ON creator_submissions
FOR EACH ROW EXECUTE FUNCTION snapshot_creator_post_referral_share();
