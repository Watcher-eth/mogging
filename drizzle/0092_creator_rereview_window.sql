ALTER TABLE creator_sprints
  ADD COLUMN ended_at timestamp,
  ADD COLUMN budget_filled_at timestamp;
--> statement-breakpoint
UPDATE creator_sprints SET ended_at = least(ends_at, updated_at, timezone('UTC', statement_timestamp()))
WHERE status = 'ended';
--> statement-breakpoint
CREATE FUNCTION track_creator_campaign_end() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'ended' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.ended_at := least(NEW.ends_at, timezone('UTC', statement_timestamp()));
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
      NEW.ended_at := least(NEW.ends_at, timezone('UTC', statement_timestamp()));
    END IF;
  ELSE
    NEW.ended_at := NULL;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER creator_campaign_end
BEFORE INSERT OR UPDATE OF status ON creator_sprints
FOR EACH ROW EXECUTE FUNCTION track_creator_campaign_end();
--> statement-breakpoint
CREATE FUNCTION track_creator_campaign_budget_fill(campaign_id text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  pool_id text;
  pool_budget integer;
  allocated bigint;
BEGIN
  SELECT coalesce(budget_pool_id, id) INTO pool_id FROM creator_sprints WHERE id = campaign_id;
  IF pool_id IS NULL THEN RETURN; END IF;
  SELECT budget_cents INTO pool_budget FROM creator_sprints
    WHERE id = pool_id AND budget_filled_at IS NULL FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  -- Use the same content commitments and pending reservations as the campaign budget.
  SELECT coalesce(sum(coalesce(s.approved_amount_cents, 0) + CASE
    WHEN s.status IN ('pending', 'in_review') AND NOT s.is_draft THEN greatest(0,
      creator_campaign_expected_payout(s.sprint_terms, s.view_count_threshold, s.us_audience_percent)
        - coalesce(s.approved_amount_cents, 0))
    ELSE 0 END), 0)
  INTO allocated
  FROM creator_submissions s JOIN creator_sprints c ON c.id = s.sprint_id
  WHERE coalesce(c.budget_pool_id, c.id) = pool_id;

  SELECT allocated + coalesce(sum(
    CASE WHEN coalesce(src.budget_pool_id, src.id) = pool_id
      THEN CASE WHEN s.campaign_payout_corrected
        THEN greatest(0, t.amount_cents - coalesce(s.approved_amount_cents, 0))
        ELSE t.amount_cents END ELSE 0 END
    - CASE WHEN coalesce(dst.budget_pool_id, dst.id) = pool_id AND NOT s.campaign_payout_corrected
      THEN t.amount_cents ELSE 0 END), 0)
  INTO allocated
  FROM creator_campaign_transfers t
  JOIN creator_submissions s ON s.id = t.submission_id
  JOIN creator_sprints src ON src.id = t.from_sprint_id
  JOIN creator_sprints dst ON dst.id = t.to_sprint_id
  WHERE coalesce(src.budget_pool_id, src.id) = pool_id OR coalesce(dst.budget_pool_id, dst.id) = pool_id;

  IF allocated >= pool_budget THEN
    UPDATE creator_sprints SET budget_filled_at = timezone('UTC', statement_timestamp()) WHERE id = pool_id;
  END IF;
END
$$;
--> statement-breakpoint
CREATE FUNCTION track_creator_campaign_budget_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'creator_submissions' THEN
    PERFORM track_creator_campaign_budget_fill(NEW.sprint_id);
    IF TG_OP = 'UPDATE' AND OLD.sprint_id IS DISTINCT FROM NEW.sprint_id THEN
      PERFORM track_creator_campaign_budget_fill(OLD.sprint_id);
    END IF;
  ELSIF TG_TABLE_NAME = 'creator_campaign_transfers' THEN
    IF TG_OP = 'UPDATE' AND
      (OLD.from_sprint_id, OLD.to_sprint_id, OLD.amount_cents) IS NOT DISTINCT FROM
      (NEW.from_sprint_id, NEW.to_sprint_id, NEW.amount_cents) THEN RETURN NULL; END IF;
    IF TG_OP <> 'DELETE' THEN
      PERFORM track_creator_campaign_budget_fill(NEW.from_sprint_id);
      PERFORM track_creator_campaign_budget_fill(NEW.to_sprint_id);
    END IF;
    IF TG_OP <> 'INSERT' THEN
      PERFORM track_creator_campaign_budget_fill(OLD.from_sprint_id);
      PERFORM track_creator_campaign_budget_fill(OLD.to_sprint_id);
    END IF;
  ELSE
    PERFORM track_creator_campaign_budget_fill(NEW.id);
    IF TG_OP = 'UPDATE' AND OLD.budget_pool_id IS DISTINCT FROM NEW.budget_pool_id THEN
      PERFORM track_creator_campaign_budget_fill(coalesce(OLD.budget_pool_id, OLD.id));
    END IF;
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
-- Evaluate the final allocations after any campaign transfer in this transaction.
CREATE CONSTRAINT TRIGGER creator_submission_budget_fill_insert
AFTER INSERT ON creator_submissions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (NEW.sprint_id IS NOT NULL AND NOT NEW.is_draft)
EXECUTE FUNCTION track_creator_campaign_budget_change();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER creator_submission_budget_fill_update
AFTER UPDATE ON creator_submissions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (
  (OLD.sprint_id, OLD.is_draft, OLD.status, OLD.approved_amount_cents, OLD.sprint_terms, OLD.view_count_threshold, OLD.us_audience_percent, OLD.campaign_payout_corrected)
  IS DISTINCT FROM
  (NEW.sprint_id, NEW.is_draft, NEW.status, NEW.approved_amount_cents, NEW.sprint_terms, NEW.view_count_threshold, NEW.us_audience_percent, NEW.campaign_payout_corrected)
)
EXECUTE FUNCTION track_creator_campaign_budget_change();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER creator_transfer_budget_fill
AFTER INSERT OR DELETE OR UPDATE ON creator_campaign_transfers
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION track_creator_campaign_budget_change();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER creator_campaign_budget_fill
AFTER UPDATE ON creator_sprints
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN ((OLD.budget_cents, OLD.budget_pool_id) IS DISTINCT FROM (NEW.budget_cents, NEW.budget_pool_id))
EXECUTE FUNCTION track_creator_campaign_budget_change();
--> statement-breakpoint
-- Existing full pools have no reliable historical fill timestamp.
SELECT track_creator_campaign_budget_fill(id) FROM creator_sprints WHERE budget_pool_id IS NULL;
