import { json, parseJsonBody } from "../../src/checkout-shared.js";
import { ordersContext, orderErrorResponse } from "../../src/order-http.js";
import { isCheckoutKey, query } from "../../src/orders.js";

export async function onRequestPost(context) {
  try {
    const data = await parseJsonBody(context.request, 1024).catch(() => ({}));
    if (!isCheckoutKey(data.checkoutKey)) return json(400, { error: "Missing checkout reference." });
    const { checkoutKey } = data;
    const { db, env } = await ordersContext(context);
    const order = await query(db, `SELECT state, provider, provider_id, payment_id, checkout_url, capture_requested
      FROM orders WHERE mode = ? AND checkout_key = ?`, env.ORDER_MODE, checkoutKey).first();
    if (!order) return json(200, { state: "missing" });
    let resumeUrl;
    if (order.state === "pending" && order.provider === "stripe" && order.checkout_url) {
      const url = new URL(order.checkout_url);
      if (url.protocol === "https:" && url.hostname === "checkout.stripe.com") resumeUrl = url.href;
    }
    return json(200, {
      state: order.state, provider: order.provider, resumeUrl,
      canCancel: order.state === "pending" && !order.capture_requested && (order.provider === "paypal" || Boolean(order.provider_id)),
      ...(order.state === "paid" ? { orderID: order.provider_id, paymentId: order.payment_id } : {}),
    });
  } catch (error) {
    return orderErrorResponse(error);
  }
}
