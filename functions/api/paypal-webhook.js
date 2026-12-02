import { paypalAdjustmentTypes } from "../../src/payment-adjustments.js";
import { acceptPayPalEvent } from "../../src/order-reconciliation.js";
import { parseJsonBody, json } from "../../src/checkout-shared.js";
import { identifyWebhook, ordersContext } from "../../src/order-http.js";
import { verifyPayPalWebhook } from "../../src/order-providers.js";

const activity = new Set([
  "CHECKOUT.ORDER.APPROVED", "PAYMENT.CAPTURE.COMPLETED", "PAYMENT.CAPTURE.PENDING",
  "PAYMENT.CAPTURE.DENIED", ...paypalAdjustmentTypes,
]);

export async function onRequestPost(context) {
  try {
    const { db, env, request } = await ordersContext(context, "paypal");
    const payload = await parseJsonBody(request, 512 * 1024);
    const event = { id: payload.id, type: payload.event_type };
    identifyWebhook(event);
    if (!await verifyPayPalWebhook(env, request, payload)) return json(400, { error: "Invalid signature." });
    if (!activity.has(event.type)) return json(200, { received: true });
    await acceptPayPalEvent(db, env, payload);
    return json(200, { received: true });
  } catch {
    return json(503, { error: "PayPal event could not be processed. Please retry." });
  }
}
