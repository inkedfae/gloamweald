CREATE TABLE order_environment (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  mode TEXT NOT NULL CHECK (mode IN ('live', 'test'))
);

CREATE TABLE orders (
  reference TEXT PRIMARY KEY,
  checkout_key TEXT NOT NULL UNIQUE,
  mode TEXT NOT NULL CHECK (mode IN ('live', 'test')),
  provider TEXT NOT NULL CHECK (provider IN ('paypal', 'stripe')),
  provider_id TEXT,
  checkout_url TEXT,
  snapshot TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'paid', 'expired', 'review', 'refunded')),
  payment_id TEXT,
  capture_requested INTEGER NOT NULL DEFAULT 0,
  fulfilment TEXT NOT NULL DEFAULT 'unfulfilled' CHECK (fulfilment IN ('unfulfilled', 'preparing', 'fulfilled')),
  tracking TEXT,
  issue TEXT,
  created INTEGER NOT NULL,
  next_check INTEGER NOT NULL,
  paid_at INTEGER,
  UNIQUE (provider, provider_id),
  UNIQUE (provider, payment_id)
);

CREATE TRIGGER require_order_database_environment
BEFORE INSERT ON orders
WHEN COALESCE((SELECT mode FROM order_environment WHERE singleton = 1), '') != NEW.mode
BEGIN
  SELECT RAISE(ABORT, 'Order database environment does not match.');
END;

CREATE TABLE provider_events (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  issue TEXT,
  reviewed INTEGER NOT NULL DEFAULT 0,
  received INTEGER NOT NULL,
  PRIMARY KEY (provider, event_id)
);

CREATE TABLE notifications (
  reference TEXT NOT NULL REFERENCES orders(reference),
  recipient TEXT NOT NULL CHECK (recipient IN ('merchant', 'customer')),
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  generation INTEGER NOT NULL DEFAULT 0,
  next_attempt INTEGER NOT NULL,
  first_attempt INTEGER,
  lease_until INTEGER NOT NULL DEFAULT 0,
  message_id TEXT UNIQUE,
  issue TEXT,
  PRIMARY KEY (reference, recipient)
);

CREATE TABLE order_activity (
  id INTEGER PRIMARY KEY,
  reference TEXT NOT NULL REFERENCES orders(reference),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  created INTEGER NOT NULL
);

CREATE INDEX orders_reconcile ON orders (mode, state, next_check);
CREATE INDEX orders_fulfilment ON orders (mode, state, fulfilment, paid_at);
CREATE INDEX notifications_due ON notifications (status, next_attempt, lease_until);
CREATE INDEX provider_events_issues ON provider_events (issue, received);

CREATE TABLE email_events (
  event_id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL,
  status TEXT NOT NULL,
  occurred INTEGER NOT NULL
);
CREATE INDEX email_events_message ON email_events (message_id, occurred);

CREATE TABLE reconciliation_checkpoints (
  provider TEXT PRIMARY KEY,
  completed_through INTEGER NOT NULL,
  window_end INTEGER,
  next_page TEXT
);
