import { sendSavedOrderNotification } from "./customer-order-emails.js";
import { DAY, query } from "./orders.js";

const minute = 60_000;

export async function applyDeliveryEvents(db, messageId) {
  await query(db, `UPDATE notifications SET status = (
      SELECT status FROM email_events WHERE message_id = ? ORDER BY CASE WHEN status = 'delayed' THEN 0 ELSE 1 END DESC, occurred DESC, event_id DESC LIMIT 1
    ), issue = NULL
    WHERE message_id = ? AND status != 'held' AND EXISTS (SELECT 1 FROM email_events WHERE message_id = ?)`,
  messageId, messageId, messageId).run();
}

export async function deliverDueNotifications(db, env, send = sendSavedOrderNotification) {
  const now = Date.now();
  const { results } = await query(db, `SELECT notifications.*, orders.snapshot, orders.provider, orders.mode,
      orders.provider_id, orders.payment_id FROM notifications JOIN orders USING (reference)
    WHERE orders.mode = ? AND orders.state = 'paid' AND status IN ('pending', 'retry')
      AND next_attempt <= ? AND lease_until <= ? ORDER BY next_attempt LIMIT 3`, env.ORDER_MODE, now, now).all();

  for (const job of results) {
    const key = [job.reference, job.recipient, job.generation];
    if (job.first_attempt && now - job.first_attempt >= DAY - minute) {
      await query(db, `UPDATE notifications SET status = 'review', issue = ?
        WHERE reference = ? AND recipient = ? AND generation = ? AND status IN ('pending', 'retry')`,
      "Check Resend before resending. The previous request could have been accepted.", ...key).run();
      continue;
    }
    const lease = now + 5 * minute;
    const claim = await query(db, `UPDATE notifications SET lease_until = ?, first_attempt = COALESCE(first_attempt, ?),
        attempts = attempts + 1
      WHERE reference = ? AND recipient = ? AND generation = ? AND lease_until <= ?
        AND status IN ('pending', 'retry') AND EXISTS (SELECT 1 FROM orders WHERE reference = ? AND state = 'paid')`,
    lease, now, ...key, now, job.reference).run();
    if (!claim.meta.changes) continue;

    const stillPaid = await query(db, "SELECT 1 FROM orders WHERE reference = ? AND state = 'paid'", job.reference).first();
    if (!stillPaid) continue;

    let result;
    try {
      result = await send(env, job, job);
      if (!result.id && !result.skipped) throw new Error("No notification identifier.");
    } catch {
      const delay = Math.min(60, 2 ** (job.attempts + 1)) * minute;
      await query(db, `UPDATE notifications SET status = 'retry', lease_until = 0, next_attempt = ?, issue = ?
        WHERE reference = ? AND recipient = ? AND generation = ? AND lease_until = ?`,
      now + delay, "Email submission could not be confirmed. Automatic retry scheduled.", ...key, lease).run();
      continue;
    }
    await query(db, `UPDATE notifications SET status = ?, message_id = ?, lease_until = 0, issue = NULL
      WHERE reference = ? AND recipient = ? AND generation = ? AND lease_until = ?`,
    result.skipped ? "skipped" : "sent", result.id || null, ...key, lease).run();
    if (result.id) await applyDeliveryEvents(db, result.id);
  }
}

export async function resendNotification(db, reference, recipient, actor) {
  const now = Date.now();
  await db.batch([
    query(db, `INSERT INTO order_activity (reference, actor, action, created)
      SELECT reference, ?, ?, ? FROM notifications JOIN orders USING (reference)
      WHERE reference = ? AND recipient = ? AND orders.state = 'paid'
        AND status IN ('failed', 'bounced', 'suppressed', 'review', 'retry') AND lease_until <= ?`,
    actor, `Resend ${recipient} notification`, now, reference, recipient, now),
    query(db, `UPDATE notifications SET status = 'pending', generation = generation +
        CASE WHEN status IN ('failed', 'bounced', 'suppressed', 'review') THEN 1 ELSE 0 END,
      first_attempt = CASE WHEN status = 'retry' THEN first_attempt ELSE NULL END,
      next_attempt = ?, lease_until = 0, message_id = NULL, issue = NULL
      WHERE reference = ? AND recipient = ? AND status IN ('failed', 'bounced', 'suppressed', 'review', 'retry')
        AND lease_until <= ? AND EXISTS (SELECT 1 FROM orders WHERE reference = ? AND state = 'paid')`,
    now, reference, recipient, now, reference),
  ]);
}
