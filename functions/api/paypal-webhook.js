import { paypalEventDetails } from "../../src/order-reconciliation.js";
import { json } from "../../src/checkout-shared.js";
import { identifyWebhook, ordersContext } from "../../src/order-http.js";
import { acceptPaymentEvent, verifyPayPalWebhook } from "../../src/order-providers.js";

const activity = new Set([
  "CHECKOUT.ORDER.APPROVED", "PAYMENT.CAPTURE.COMPLETED", "PAYMENT.CAPTURE.PENDING",
  "PAYMENT.CAPTURE.DENIED", "PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED",
]);

export async function onRequestPost(context) {
  try {
    const { db, env, request } = await ordersContext(context, "paypal");
    const payload = await request.json();
    const event = { id: payload.id, type: payload.event_type };
    identifyWebhook(event);
    if (!await verifyPayPalWebhook(env, request, payload)) return json(400, { error: "Invalid signature." });
    if (!activity.has(event.type)) return json(200, { received: true });
    const { providerId, reference, reversal } = paypalEventDetails(payload);
    await acceptPaymentEvent(db, env, "paypal", event, providerId, reference, reversal);
    return json(200, { received: true });
  } catch {
    return json(503, { error: "PayPal event could not be processed. Please retry." });
  }
}
