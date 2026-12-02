ALTER TABLE payment_adjustments ADD COLUMN dispute_id TEXT;
ALTER TABLE payment_adjustments ADD COLUMN dispute_outcome TEXT;
ALTER TABLE payment_adjustments ADD COLUMN refunded_minor INTEGER;
ALTER TABLE orders ADD COLUMN refunded_minor INTEGER;
ALTER TABLE notifications ADD COLUMN held_from TEXT;
ALTER TABLE provider_events ADD COLUMN reviewed_by TEXT;
ALTER TABLE provider_events ADD COLUMN reviewed_at INTEGER;
ALTER TABLE reconciliation_checkpoints ADD COLUMN claim_until INTEGER NOT NULL DEFAULT 0;
