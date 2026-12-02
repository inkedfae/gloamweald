import { paypalBaseUrl, stripeApiRequest } from "./checkout-shared.js";
import { query } from "./orders.js";
import { acceptPaymentEvent, paypalRequest } from "./order-providers.js";
import { isLegacyStripeSession, recoverLegacyStripeOrder } from "./legacy-stripe-order.js";

const minute = 60_000;
const paypalPath = "/v1/notifications/webhooks-events";
const paymentLookback = 2 * 60 * minute;

export function paypalEventDetails(payload) {
  const event = { id: payload.id, type: payload.event_type };
  const item = payload.resource;
  const links = item.supplementary_data?.related_ids;
  const captureLink = item.links?.find((link) => link.rel === "up")?.href;
  const paymentId = links?.capture_id || captureLink?.match(/\/captures\/([^/?]+)$/)?.[1];
  const providerId = event.type === "CHECKOUT.ORDER.APPROVED" ? item.id : links?.order_id;
  const status = event.type === "PAYMENT.CAPTURE.REVERSED" ? "reversed"
    : event.type === "PAYMENT.CAPTURE.REFUNDED" ? "refund-review" : null;
  const adjustment = status ? { paymentId, providerOrderId: providerId, status, occurred: Date.parse(payload.create_time) } : null;
  return { event, providerId, reference: item.invoice_id || item.custom_id, adjustment };
}

async function sweepStripe(db, env, start, end, cursor) {
  const params = new URLSearchParams({ limit: "3", "created[gte]": String(Math.floor(start / 1000)), "created[lt]": String(Math.ceil(end / 1000)) });
  if (cursor) params.set("starting_after", cursor);
  const response = await stripeApiRequest(env, "checkout/sessions?" + params);
  if (!Array.isArray(response.data)) throw new Error("Stripe sessions could not be listed.");
  for (const session of response.data) {
    if (session.payment_status !== "paid" || !session.client_reference_id?.startsWith("GLOAM-") ||
        session.livemode !== (env.ORDER_MODE === "live")) continue;
    if (isLegacyStripeSession(session)) await recoverLegacyStripeOrder(db, env, session);
    await acceptPaymentEvent(db, env, "stripe", { id: "reconcile-" + session.id, type: "checkout.session.reconciled" },
      session.id, session.client_reference_id);
  }
  return response.has_more ? response.data.at(-1)?.id : null;
}

async function sweepPayPal(db, env, start, end, cursor) {
  const params = new URLSearchParams(cursor || {
    page_size: "3", start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString(),
    event_type: "PAYMENT.CAPTURE.COMPLETED",
  });
  const response = await paypalRequest(env, paypalPath + "?" + params);
  if (!Array.isArray(response.events)) throw new Error("PayPal payment events could not be listed.");
  for (const payload of response.events) {
    if (payload.event_type !== "PAYMENT.CAPTURE.COMPLETED") continue;
    const { event, providerId, reference } = paypalEventDetails(payload);
    await acceptPaymentEvent(db, env, "paypal", event, providerId, reference);
  }
  const next = response.links?.find((link) => link.rel === "next");
  if (!next) return null;
  const url = new URL(next.href);
  if (url.origin !== paypalBaseUrl(env) || url.pathname !== paypalPath) throw new Error("Unexpected PayPal pagination URL.");
  return url.search;
}

export async function sweepProviderActivity(db, env, provider, now = Date.now()) {
  const checkpoint = await query(db, "SELECT * FROM reconciliation_checkpoints WHERE provider = ?", provider).first();
  const configuredStart = Date.parse(env.ORDER_RECONCILE_FROM || "") ||
    (checkpoint ? checkpoint.completed_through - 15 * minute : now - paymentLookback);
  const completed = checkpoint?.completed_through ?? configuredStart;
  if (!checkpoint?.next_page && now - completed < 30 * minute) return;
  const start = Math.max(configuredStart, completed - 15 * minute);
  const end = checkpoint?.window_end ?? Math.min(now, completed + 24 * 60 * minute);
  const nextPage = provider === "paypal"
    ? await sweepPayPal(db, env, start, end, checkpoint?.next_page)
    : await sweepStripe(db, env, start, end, checkpoint?.next_page);
  await query(db, `INSERT INTO reconciliation_checkpoints (provider, completed_through, window_end, next_page) VALUES (?, ?, ?, ?)
    ON CONFLICT(provider) DO UPDATE SET completed_through = excluded.completed_through,
    window_end = excluded.window_end, next_page = excluded.next_page`,
  provider, nextPage ? completed : end, nextPage ? end : null, nextPage || null).run();
}
