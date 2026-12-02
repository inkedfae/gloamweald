import { sweepProviderActivity } from "../src/order-reconciliation.js";
import { assertDatabaseMode, DAY, query } from "../src/orders.js";
import { reconcileDueOrders } from "../src/order-providers.js";
import { deliverDueNotifications } from "../src/order-notifications.js";

export default {
  async scheduled(_event, env) {
    if (!["live", "test"].includes(env.ORDER_MODE) || !env.ORDER_DB) throw new Error("Order Worker is missing its environment binding.");
    const live = env.ORDER_MODE === "live";
    if (env.PAYPAL_ENV !== (live ? "live" : "sandbox") ||
        !new RegExp(`^(sk|rk)_${live ? "live" : "test"}_`).test(env.STRIPE_SECRET_KEY || "")) {
      throw new Error("Order Worker payment credentials do not match this environment.");
    }
    const db = env.ORDER_DB;
    await assertDatabaseMode(db, env.ORDER_MODE);
    await reconcileDueOrders(db, env);
    await deliverDueNotifications(db, env);
    const provider = Math.floor(Date.now() / (5 * 60_000)) % 2 ? "stripe" : "paypal";
    await sweepProviderActivity(db, env, provider);
    const { count } = await query(db, `SELECT (
      (SELECT count(*) FROM orders WHERE mode = ? AND (issue IS NOT NULL OR (state = 'pending' AND capture_requested = 1 AND created < ?))) +
      (SELECT count(*) FROM provider_events WHERE issue IS NOT NULL) +
      (SELECT count(*) FROM notifications WHERE status IN ('bounced', 'failed', 'suppressed', 'review')
        OR (status IN ('retry', 'delayed') AND first_attempt < ?))
    ) AS count`, env.ORDER_MODE, Date.now() - 15 * 60_000, Date.now() - 15 * 60_000).first();
    await db.batch([
      query(db, "DELETE FROM email_events WHERE occurred < ?", Date.now() - 14 * DAY),
      query(db, "DELETE FROM orders WHERE mode = ? AND state = 'expired' AND created < ? AND payment_id IS NULL", env.ORDER_MODE, Date.now() - 30 * DAY),
    ]);
    if (env.ORDER_HEARTBEAT_URL) {
      const response = await fetch(env.ORDER_HEARTBEAT_URL.replace(/\/$/, "") + (count ? "/fail" : ""), {
        method: "POST", body: count ? `${count} order or notification issues need review.` : "",
      });
      if (!response.ok) throw new Error("External order monitor did not acknowledge this run.");
    }
  },
};
