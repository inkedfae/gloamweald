const minute = 60_000;
export const DAY = 24 * 60 * minute;
export const checkoutUnavailable = "Checkout is temporarily unavailable. Your cart is still here. Please try again later.";
export const paymentPending = "Your payment could not be confirmed yet. Keep your receipt or payment reference and contact Gloamweald before trying again.";

export class OrderError extends Error {
  constructor(message, status = 400, restart = false) {
    super(message);
    this.status = status;
    this.restart = restart;
  }
}

export function orderDatabase(env, test) {
  if (!env.ORDER_DB || env.ORDER_MODE !== (test ? "test" : "live")) {
    throw new OrderError(checkoutUnavailable, 503);
  }
  return env.ORDER_DB;
}

export async function assertDatabaseMode(db, mode) {
  const row = await query(db, "SELECT mode FROM order_environment WHERE singleton = 1").first();
  if (row?.mode !== mode) throw new OrderError(checkoutUnavailable, 503);
}

export function query(db, sql, ...params) {
  return db.prepare(sql).bind(...params);
}

export function orderByProvider(db, provider, id) {
  return query(db, "SELECT * FROM orders WHERE provider = ? AND provider_id = ?", provider, id).first();
}

export function orderByReference(db, reference) {
  return query(db, "SELECT * FROM orders WHERE reference = ?", reference).first();
}

export function isCheckoutKey(value) {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export async function reserveOrder(db, snapshot, provider, checkoutKey, test) {
  if (!isCheckoutKey(checkoutKey)) {
    throw new OrderError("Refresh the cart before starting checkout.");
  }
  const mode = test ? "test" : "live";
  const now = Date.now();
  await query(db, `INSERT INTO orders (reference, checkout_key, mode, provider, snapshot, created, next_check)
    VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(checkout_key) DO NOTHING`,
  snapshot.reference, checkoutKey, mode, provider, JSON.stringify(snapshot), now, now + 2 * minute).run();
  const order = await query(db, "SELECT * FROM orders WHERE checkout_key = ? AND mode = ?", checkoutKey, mode).first();
  if (order?.state === "expired") throw new OrderError("The earlier checkout expired.", 409, true);
  if (!order || order.state !== "pending") throw new OrderError(paymentPending, 409);
  const orderDetails = ({ reference, createdAt, ...details }) => JSON.stringify(details);
  if (orderDetails(JSON.parse(order.snapshot)) !== orderDetails(snapshot)) {
    throw new OrderError("The cart or delivery details have changed since payment started. Cancel the earlier checkout before trying again.", 409);
  }
  if (order.provider !== provider) {
    throw new OrderError("A payment is already in progress. Complete or cancel that checkout before choosing another payment method.", 409);
  }
  if (!order.provider_id && now - order.created >= 5 * 60 * minute) {
    throw new OrderError(paymentPending, 409);
  }
  return order;
}

export async function bindProviderOrder(db, order, providerId, url = null) {
  if (!providerId) throw new Error("Payment provider returned no order ID.");
  const result = await query(db, `UPDATE orders SET provider_id = ?, checkout_url = ?
    WHERE reference = ? AND (provider_id IS NULL OR provider_id = ?)`,
  providerId, url, order.reference, providerId).run();
  if (!result.meta.changes) throw new Error("Payment provider returned conflicting order IDs.");
}

export async function cancelOrder(db, order) {
  const result = await query(db, `UPDATE orders SET state = 'expired'
    WHERE reference = ? AND state = 'pending' AND capture_requested = 0`, order.reference).run();
  return result.meta.changes > 0;
}

export async function requireCapture(db, order) {
  const result = await query(db, `UPDATE orders SET capture_requested = 1, next_check = ?
    WHERE reference = ? AND state = 'pending'`, Date.now() + 2 * minute, order.reference).run();
  return result.meta.changes > 0;
}

export async function recordPayment(db, order, { paymentId, amount, currency, notifiedRecipients = [] }, event) {
  const snapshot = JSON.parse(order.snapshot);
  if (Math.round(snapshot.total * 100) !== amount || snapshot.currency !== currency || !paymentId) {
    await query(db, `UPDATE orders SET state = 'review', issue = ?
      WHERE reference = ? AND state IN ('pending', 'expired')`, "Verified payment did not match the saved order total or currency.", order.reference).run();
    throw new OrderError(paymentPending, 409);
  }
  if (order.payment_id && order.payment_id !== paymentId) {
    await query(db, "UPDATE orders SET issue = ? WHERE reference = ?", "A second payment was reported for this order.", order.reference).run();
    throw new OrderError(paymentPending, 409);
  }
  const now = Date.now();
  const operations = [
    query(db, `UPDATE orders SET payment_id = ?, state = 'paid', paid_at = ?, issue = NULL, financial_status = 'paid'
      WHERE reference = ? AND state IN ('pending', 'expired', 'review', 'refunded') AND payment_id IS NULL`, paymentId, now, order.reference),
    ...paymentHoldStatements(db, order.reference),
    ...["merchant", "customer"].map((recipient) => query(db, `INSERT INTO notifications (reference, recipient, status, next_attempt)
      SELECT reference, ?, ?, ? FROM orders WHERE reference = ? AND state = 'paid' AND payment_id = ?
      ON CONFLICT (reference, recipient) DO NOTHING`, recipient, notifiedRecipients.includes(recipient) ? "sent" : "pending",
    now, order.reference, paymentId)),
  ];
  if (event) operations.push(eventRecord(db, order.provider, event, order.provider_id));
  await db.batch(operations);
  const saved = await orderByReference(db, order.reference);
  if (saved.payment_id !== paymentId) throw new OrderError(paymentPending, 409);
  return saved;
}

export function eventRecord(db, provider, event, providerId, issue = null) {
  return query(db, `INSERT INTO provider_events (provider, event_id, event_type, provider_id, issue, received)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(provider, event_id) DO UPDATE SET issue = excluded.issue`,
  provider, event.id, event.type, providerId || "", issue, Date.now());
}

// Match inside the transaction so a simultaneous payment bind cannot leave an adjustment orphaned.
const adjustmentMatchesOrder = `a.provider = orders.provider AND (
  a.payment_id = orders.payment_id OR (
    (a.payment_id IS NULL OR orders.payment_id IS NULL) AND
    (a.provider_order_id = orders.provider_id OR (a.provider_order_id IS NULL AND a.reference = orders.reference))
  )
)`;
const adjustmentIssue = "Provider reported a payment adjustment. Verify the payment before fulfilling.";

function paymentHoldStatements(db, reference) {
  return financialStatements(db, "orders.reference = ?", [reference]);
}

function financialStatements(db, scope, bindings) {
  const affected = `SELECT orders.reference FROM orders WHERE ${scope}`;
  return [
    query(db, `WITH matched AS (
      SELECT orders.reference AS order_ref, a.*,
        ROW_NUMBER() OVER (PARTITION BY orders.reference, a.dispute_id
          ORDER BY occurred DESC, CASE dispute_outcome WHEN 'lost' THEN 4 WHEN 'uncertain' THEN 3
            WHEN 'open' THEN 2 WHEN 'won' THEN 1 ELSE 0 END DESC, event_id DESC) AS newest
      FROM orders JOIN payment_adjustments a ON (${adjustmentMatchesOrder}) WHERE ${scope}
    ), effective AS (
      SELECT order_ref, MAX(refunded_minor) AS refunded_minor, MAX(CASE
        WHEN status = 'reversed' THEN 90
        WHEN status = 'refunded' THEN 80
        WHEN dispute_id IS NOT NULL AND newest = 1 AND dispute_outcome = 'lost' THEN 75
        WHEN status = 'partially-refunded' THEN 70
        WHEN status = 'refund-review' THEN 65
        WHEN dispute_id IS NULL AND status IN ('disputed', 'dispute-resolved')
          AND COALESCE(dispute_outcome, '') != 'legacy-verified' AND NOT EXISTS (
            SELECT 1 FROM matched verified WHERE verified.order_ref = matched.order_ref
              AND verified.dispute_outcome = 'legacy-verified' AND verified.occurred >= matched.occurred
          ) THEN 60
        WHEN dispute_id IS NOT NULL AND newest = 1 AND dispute_outcome = 'open' THEN 55
        WHEN dispute_id IS NOT NULL AND newest = 1 AND dispute_outcome = 'uncertain' THEN 50
        WHEN dispute_id IS NOT NULL AND newest = 1 AND dispute_outcome = 'won' THEN 10
        ELSE 0 END) AS rank
      FROM matched GROUP BY order_ref
    ), decision AS (
      SELECT order_ref, refunded_minor, CASE rank
        WHEN 90 THEN 'reversed' WHEN 80 THEN 'refunded' WHEN 75 THEN 'dispute-lost'
        WHEN 70 THEN 'partially-refunded' WHEN 65 THEN 'refund-review'
        WHEN 60 THEN 'dispute-review' WHEN 55 THEN 'disputed' WHEN 50 THEN 'dispute-review'
        WHEN 10 THEN 'dispute-won' ELSE 'dispute-review' END AS outcome, rank >= 50 AS held
      FROM effective
    )
    UPDATE orders SET financial_status = decision.outcome, refunded_minor = decision.refunded_minor,
      state = CASE WHEN decision.held AND decision.outcome IN ('refunded', 'reversed', 'dispute-lost') THEN 'refunded'
        WHEN decision.held THEN 'review'
        WHEN orders.payment_id IS NOT NULL AND (orders.issue IS NULL OR orders.issue = ?) THEN 'paid'
        WHEN orders.state = 'expired' OR orders.payment_id IS NULL THEN orders.state ELSE 'review' END,
      issue = CASE
        WHEN decision.held AND (decision.outcome NOT IN ('refunded', 'reversed', 'dispute-lost') OR orders.fulfilment != 'unfulfilled') THEN ?
        WHEN orders.issue = ? THEN NULL ELSE orders.issue END
    FROM decision WHERE orders.reference = decision.order_ref`,
    ...bindings, adjustmentIssue, adjustmentIssue, adjustmentIssue),
    query(db, `UPDATE notifications SET status = 'held', held_from = status
      WHERE reference IN (${affected}) AND status IN ('pending', 'retry')
      AND EXISTS (SELECT 1 FROM orders WHERE reference = notifications.reference AND state IN ('refunded', 'review'))`,
    ...bindings),
    query(db, `UPDATE notifications SET status = CASE WHEN message_id IS NOT NULL THEN COALESCE((SELECT status FROM email_events WHERE message_id = notifications.message_id
        ORDER BY CASE WHEN status = 'delayed' THEN 0 ELSE 1 END DESC, occurred DESC, event_id DESC LIMIT 1), 'sent')
        ELSE COALESCE(held_from, CASE WHEN attempts = 0 THEN 'pending' ELSE 'review' END) END,
      issue = CASE WHEN message_id IS NULL AND (held_from = 'review' OR (held_from IS NULL AND attempts > 0)) THEN
        'Check Resend before resending. The previous request could have been accepted.' ELSE NULL END,
      held_from = NULL
      WHERE reference IN (${affected}) AND status = 'held'
      AND EXISTS (SELECT 1 FROM orders WHERE reference = notifications.reference AND state = 'paid')`,
    ...bindings),
    query(db, `UPDATE provider_events SET issue = NULL WHERE issue IS NOT NULL AND EXISTS (
      SELECT 1 FROM payment_adjustments a JOIN orders ON (${adjustmentMatchesOrder})
      WHERE ${scope} AND a.provider = provider_events.provider AND a.event_id = provider_events.event_id
    )`, ...bindings),
  ];
}

export function recordPaymentAdjustment(db, provider, event, adjustment) {
  return recordPaymentAdjustments(db, provider, [{ event, adjustment }]);
}

export async function recordPaymentAdjustments(db, provider, entries) {
  if (!entries.length) return;
  const ids = entries.map(({ event }) => event.id);
  const scope = `EXISTS (SELECT 1 FROM payment_adjustments a
    WHERE a.provider = ? AND a.event_id IN (${ids.map(() => "?").join(", ")}) AND (${adjustmentMatchesOrder}))`;
  await db.batch([
    ...entries.flatMap(({ event, adjustment }) => {
      const { paymentId, providerOrderId, reference, status, occurred, disputeId, disputeOutcome, refundedMinor } = adjustment;
      return [
        query(db, `INSERT INTO payment_adjustments (provider, event_id, payment_id, provider_order_id, reference,
          status, occurred, dispute_id, dispute_outcome, refunded_minor)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(provider, event_id) DO NOTHING`,
        provider, event.id, paymentId || null, providerOrderId || null, reference || null, status, occurred || Date.now(),
        disputeId || null, disputeOutcome || null, refundedMinor ?? null),
        eventRecord(db, provider, event, providerOrderId || paymentId, "Verified payment adjustment awaits a matching order."),
      ];
    }),
    ...financialStatements(db, scope, [provider, ...ids]),
    ...["merchant", "customer"].map((recipient) => query(db, `INSERT INTO notifications (reference, recipient, next_attempt)
      SELECT orders.reference, ?, ? FROM orders WHERE orders.state = 'paid' AND orders.payment_id IS NOT NULL
        AND ${scope} ON CONFLICT (reference, recipient) DO NOTHING`, recipient, Date.now(), provider, ...ids)),
  ]);
}
