import { json, parseJsonBody, paypalEnvironment, verifyOrderToken } from "../../src/checkout-shared.js";
import { capturePayPal } from "../../src/order-providers.js";
import { ordersContext, orderErrorResponse } from "../../src/order-http.js";
import { bindProviderOrder, isCheckoutKey, orderByProvider, OrderError, paymentPending, reserveOrder } from "../../src/orders.js";

export async function onRequestPost(context) {
  try {
    const { orderID, orderToken } = await parseJsonBody(context.request).catch(() => ({}));
    if (typeof orderID !== "string" || !/^[a-z0-9-]{1,80}$/i.test(orderID) ||
        (!isCheckoutKey(orderToken) && (typeof orderToken !== "string" || !/^[a-z0-9_-]+\.[a-z0-9_-]{43}$/i.test(orderToken)))) {
      throw new OrderError("Missing PayPal order reference.");
    }
    const { db, env, test } = await ordersContext(context, "paypal");
    let row = await orderByProvider(db, "paypal", orderID);
    let key = orderToken;
    // Carry signed checkout sessions from the previous release through cutover.
    if (orderToken.includes(".")) {
      let legacy;
      try {
        legacy = await verifyOrderToken(env, orderToken);
      } catch {
        throw new OrderError("This PayPal checkout could not be verified.");
      }
      if (legacy.paypalOrderId !== orderID || Boolean(legacy.preview) !== test ||
          legacy.paypalEnvironment !== paypalEnvironment(env)) throw new OrderError("This PayPal checkout could not be verified.");
      if (!row) {
        const saved = await reserveOrder(db, legacy, "paypal", crypto.randomUUID(), test);
        await bindProviderOrder(db, saved, orderID);
        row = await orderByProvider(db, "paypal", orderID);
      }
      key = row.checkout_key;
    }
    if (row?.mode !== env.ORDER_MODE) throw new OrderError("This PayPal checkout could not be verified.");
    const paid = await capturePayPal(db, env, row, key);
    return json(200, { orderID, captureID: paid.payment_id, test });
  } catch (error) {
    return orderErrorResponse(error, paymentPending);
  }
}
