import { isLegacyStripeSession, recoverLegacyStripeOrder } from "../../src/legacy-stripe-order.js";
import { readRequestText, json, retrieveStripeCheckoutSession, verifyStripeWebhookSignature } from "../../src/checkout-shared.js";
import { identifyWebhook, ordersContext } from "../../src/order-http.js";
import { acceptPaymentEvent } from "../../src/order-providers.js";

const activity = new Set([
  "checkout.session.completed", "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed", "checkout.session.expired", "charge.refunded", "charge.dispute.created", "charge.dispute.closed",
]);

export async function onRequestPost(context) {
  try {
    const { db, env, request, test } = await ordersContext(context, "stripe");
    let event;
    try {
      event = await verifyStripeWebhookSignature(env, await readRequestText(request, 512 * 1024), request.headers.get("Stripe-Signature") || "");
      identifyWebhook(event);
    } catch {
      return json(400, { error: "Invalid Stripe signature or event." });
    }
    if (event.livemode !== !test) return json(400, { error: "Stripe event did not match this environment." });
    if (!activity.has(event.type)) return json(200, { received: true });
    const object = event.data.object;
    const adjustment = event.type.startsWith("charge.") ? {
      paymentId: typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id,
      status: event.type === "charge.refunded" ? (object.refunded ? "refunded" : "partially-refunded")
        : (event.type === "charge.dispute.closed" ? "dispute-resolved" : "disputed"),
      occurred: Number(event.created) * 1000,
    } : null;
    if (!adjustment && isLegacyStripeSession(object) && object.payment_status === "paid") {
      await recoverLegacyStripeOrder(db, env, await retrieveStripeCheckoutSession(env, object.id));
    }
    await acceptPaymentEvent(
      db, env, "stripe", event, adjustment ? null : object.id,
      object.client_reference_id || object.metadata?.reference, adjustment,
    );
    return json(200, { received: true });
  } catch {
    return json(503, { error: "Stripe event could not be processed. Please retry." });
  }
}
