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

export async function reserveOrder(db, snapshot, provider, checkoutKey, test) {
  if (typeof checkoutKey !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(checkoutKey)) {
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

export async function recordPayment(db, order, { paymentId, amount, currency }, event) {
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
    query(db, `UPDATE orders SET payment_id = ?, state = 'paid', paid_at = ?, issue = NULL
      WHERE reference = ? AND state IN ('pending', 'expired') AND payment_id IS NULL`, paymentId, now, order.reference),
    ...["merchant", "customer"].map((recipient) => query(db, `INSERT INTO notifications (reference, recipient, next_attempt)
      SELECT reference, ?, ? FROM orders WHERE reference = ? AND state = 'paid' AND payment_id = ?
      ON CONFLICT (reference, recipient) DO NOTHING`, recipient, now, order.reference, paymentId)),
  ];
  if (event) operations.push(eventRecord(db, order.provider, event, order.provider_id));
  await db.batch(operations);
  const saved = await orderByReference(db, order.reference);
  if (saved.payment_id !== paymentId || saved.state !== "paid") throw new OrderError(paymentPending, 409);
  return saved;
}

export function eventRecord(db, provider, event, providerId, issue = null) {
  return query(db, `INSERT INTO provider_events (provider, event_id, event_type, provider_id, issue, received)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(provider, event_id) DO UPDATE SET issue = CASE WHEN provider_events.reviewed = 1 THEN NULL ELSE excluded.issue END`,
  provider, event.id, event.type, providerId || "", issue, Date.now());
}

export async function recordReversal(db, order, event) {
  await db.batch([
    query(db, "UPDATE orders SET state = 'refunded', issue = ? WHERE reference = ?",
      "Provider reported a refund, reversal or dispute. Review the payment before fulfilling.", order.reference),
    query(db, "UPDATE notifications SET status = 'held' WHERE reference = ? AND status IN ('pending', 'retry')", order.reference),
    eventRecord(db, order.provider, event, order.provider_id),
  ]);
}
