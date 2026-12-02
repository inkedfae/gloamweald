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
        WHERE reference = ? AND recipient = ? AND generation = ? AND status IN ('pending', 'retry') AND lease_until <= ?`,
      "Check Resend before resending. The previous request could have been accepted.", ...key, now).run();
      continue;
    }
    const lease = now + 5 * minute;
    const claim = await query(db, `UPDATE notifications SET lease_until = ?, first_attempt = COALESCE(first_attempt, ?),
        attempts = attempts + 1
      WHERE reference = ? AND recipient = ? AND generation = ? AND lease_until <= ?
        AND next_attempt <= ? AND status IN ('pending', 'retry') AND EXISTS (SELECT 1 FROM orders WHERE reference = ? AND state = 'paid')`,
    lease, now, ...key, now, now, job.reference).run();
    if (!claim.meta.changes) continue;

    const stillPaid = await query(db, "SELECT 1 FROM orders WHERE reference = ? AND state = 'paid'", job.reference).first();
    if (!stillPaid) {
      await query(db, `UPDATE notifications SET lease_until = 0
        WHERE reference = ? AND recipient = ? AND generation = ? AND lease_until = ?`, ...key, lease).run();
      continue;
    }

    let result;
    try {
      result = await send(env, job, job);
      if (!result.id && !result.skipped) throw new Error("No notification identifier.");
    } catch {
      const delay = Math.min(60, 2 ** (job.attempts + 1)) * minute;
      await query(db, `UPDATE notifications SET status = CASE WHEN status = 'held' THEN 'held' ELSE 'retry' END,
        held_from = CASE WHEN status = 'held' THEN 'review' ELSE held_from END, lease_until = 0, next_attempt = ?,
        issue = CASE WHEN status = 'held' THEN 'Submission during financial hold could not be confirmed. Check Resend before retrying.'
          ELSE 'Email submission could not be confirmed. Automatic retry scheduled.' END
        WHERE reference = ? AND recipient = ? AND generation = ? AND lease_until = ?
          AND status IN ('pending', 'retry', 'held')`, now + delay, ...key, lease).run();
      continue;
    }
    const status = result.skipped ? "skipped" : "sent";
    await query(db, `UPDATE notifications SET status = CASE WHEN status = 'held' THEN 'held' ELSE ? END,
      held_from = CASE WHEN status = 'held' THEN ? ELSE held_from END, message_id = ?, lease_until = 0,
      issue = CASE WHEN status = 'held' AND ? IS NOT NULL THEN 'Submitted while the financial hold was being applied.' ELSE NULL END
      WHERE reference = ? AND recipient = ? AND generation = ? AND lease_until = ?
        AND status IN ('pending', 'retry', 'held')`, status, status, result.id || null, result.id || null, ...key, lease).run();
    if (result.id) await applyDeliveryEvents(db, result.id);
  }
}

export async function resendNotification(db, reference, recipient, actor, reviewed = false) {
  const now = Date.now();
  const [updated] = await db.batch([
    query(db, `UPDATE notifications SET status = 'pending', generation = generation +
        CASE WHEN status IN ('failed', 'bounced', 'suppressed', 'review') THEN 1 ELSE 0 END,
      first_attempt = CASE WHEN status = 'retry' THEN first_attempt ELSE NULL END,
      next_attempt = ?, lease_until = 0, message_id = NULL, issue = NULL
      WHERE reference = ? AND recipient = ? AND status IN ('failed', 'bounced', 'suppressed', 'review', 'retry')
        AND lease_until <= ? AND (status != 'review' OR ? = 1)
        AND EXISTS (SELECT 1 FROM orders WHERE reference = ? AND state = 'paid')`,
    now, reference, recipient, now, Number(reviewed), reference),
    query(db, `INSERT INTO order_activity (reference, actor, action, created)
      SELECT ?, ?, ?, ? WHERE changes() = 1`, reference, actor, `Queued ${recipient} notification`, now),
  ]);
  return updated.meta.changes === 1;
}
