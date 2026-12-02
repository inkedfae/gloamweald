import { sweepProviderActivity } from "../src/order-reconciliation.js";
import { assertDatabaseMode, DAY, query } from "../src/orders.js";
import { reconcileDueOrders } from "../src/order-providers.js";
import { deliverDueNotifications } from "../src/order-notifications.js";

export default {
  async scheduled(_event, env) {
    if (!["live", "test"].includes(env.ORDER_MODE) || !env.ORDER_DB) throw new Error("Order Worker is missing its environment binding.");
    const db = env.ORDER_DB;
    await assertDatabaseMode(db, env.ORDER_MODE);

    const live = env.ORDER_MODE === "live";
    const providers = [
      ...(env.PAYPAL_ENV === (live ? "live" : "sandbox") && env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET ? ["paypal"] : []),
      ...(new RegExp(`^(sk|rk)_${live ? "live" : "test"}_`).test(env.STRIPE_SECRET_KEY || "") ? ["stripe"] : []),
    ];
    const failures = live ? ["paypal", "stripe"].filter((provider) => !providers.includes(provider))
      .map((provider) => `${provider}-configuration`) : [];
    for (const operation of failures) console.warn(JSON.stringify({ operation, category: "recovery-not-configured" }));
    async function process(operation, work) {
      try {
        await work();
      } catch {
        failures.push(operation);
        console.warn(JSON.stringify({ operation, category: "recovery-step-failed", retry: "next scheduled run" }));
      }
    }

    for (const provider of providers) {
      await process(`reconcile-${provider}`, () => reconcileDueOrders(db, env, provider));
    }
    if (providers.length) {
      const provider = providers[Math.floor(Date.now() / (5 * 60_000)) % providers.length];
      await process(`sweep-${provider}`, () => sweepProviderActivity(db, env, provider));
      if (provider === "stripe") await process("sweep-stripe-adjustments", () => sweepProviderActivity(db, env, "stripe-adjustments"));
    }
    // A provider failure must never prevent sending an already recorded order.
    await process("order-notifications", () => deliverDueNotifications(db, env));
    await process("order-cleanup", () => db.batch([
      query(db, `DELETE FROM email_events WHERE occurred < ? AND NOT EXISTS (
        SELECT 1 FROM notifications WHERE notifications.message_id = email_events.message_id
      )`, Date.now() - 14 * DAY),
      query(db, "DELETE FROM orders WHERE mode = ? AND state = 'expired' AND created < ? AND payment_id IS NULL", env.ORDER_MODE, Date.now() - 30 * DAY),
    ]));

    const overdue = Date.now() - 15 * 60_000;
    const { count } = await query(db, `SELECT (
      (SELECT count(*) FROM orders WHERE mode = ? AND (issue IS NOT NULL OR (state = 'pending' AND capture_requested = 1 AND created < ?))) +
      (SELECT count(*) FROM provider_events WHERE issue IS NOT NULL) +
      (SELECT count(*) FROM notifications WHERE status IN ('bounced', 'failed', 'suppressed', 'review')
        OR (status = 'pending' AND next_attempt < ?)
        OR (status IN ('retry', 'delayed') AND first_attempt < ?))
    ) AS count`, env.ORDER_MODE, overdue, overdue, overdue).first();
    if (env.ORDER_HEARTBEAT_URL) {
      const issue = count || failures.length;
      const response = await fetch(env.ORDER_HEARTBEAT_URL.replace(/\/$/, "") + (issue ? "/fail" : ""), {
        signal: AbortSignal.timeout(10_000), method: "POST", body: issue ? `${count} order or notification issues. Failed jobs: ${failures.join(", ") || "none"}.` : "",
      });
      if (!response.ok) throw new Error("External order monitor did not acknowledge this run.");
    }
  },
};
