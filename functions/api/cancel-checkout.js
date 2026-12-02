import { json, parseJsonBody } from "../../src/checkout-shared.js";
import { ordersContext, orderErrorResponse } from "../../src/order-http.js";
import { cancelProviderCheckout } from "../../src/order-providers.js";
import { paymentPending } from "../../src/orders.js";

export async function onRequestPost(context) {
  try {
    const { db, request, env } = await ordersContext(context);
    const { checkoutKey } = await parseJsonBody(request);
    if (typeof checkoutKey !== "string" || !checkoutKey) return json(400, { error: "Missing checkout reference." });
    if (!await cancelProviderCheckout(db, env, checkoutKey)) return json(409, { error: paymentPending });
    return json(200, { cancelled: true });
  } catch (error) {
    return orderErrorResponse(error, paymentPending);
  }
}
