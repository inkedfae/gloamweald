import { json, parseJsonBody } from "../../src/checkout-shared.js";
import { ordersContext, orderErrorResponse } from "../../src/order-http.js";
import { cancelProviderCheckout } from "../../src/order-providers.js";
import { isCheckoutKey, paymentPending } from "../../src/orders.js";

export async function onRequestPost(context) {
  try {
    const data = await parseJsonBody(context.request, 1024).catch(() => ({}));
    if (!isCheckoutKey(data.checkoutKey)) return json(400, { error: "Missing checkout reference." });
    const { checkoutKey } = data;
    const { db, env } = await ordersContext(context);
    if (!await cancelProviderCheckout(db, env, checkoutKey)) return json(409, { error: paymentPending });
    return json(200, { cancelled: true });
  } catch (error) {
    return orderErrorResponse(error, paymentPending);
  }
}
