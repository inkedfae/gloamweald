ALTER TABLE orders ADD COLUMN financial_status TEXT;
UPDATE orders SET financial_status = 'payment-adjustment' WHERE state = 'refunded';

CREATE TABLE payment_adjustments (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payment_id TEXT,
  provider_order_id TEXT,
  reference TEXT,
  status TEXT NOT NULL CHECK (status IN ('refunded', 'partially-refunded', 'refund-review', 'reversed', 'disputed', 'dispute-resolved')),
  occurred INTEGER NOT NULL,
  PRIMARY KEY (provider, event_id)
);

CREATE INDEX payment_adjustments_payment ON payment_adjustments (provider, payment_id);
CREATE INDEX payment_adjustments_order ON payment_adjustments (provider, provider_order_id);
CREATE INDEX payment_adjustments_reference ON payment_adjustments (provider, reference);
