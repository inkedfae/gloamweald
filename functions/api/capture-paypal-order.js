import { json, parseJsonBody, paypalEnvironment, verifyOrderToken } from "../../src/checkout-shared.js";
import { capturePayPal } from "../../src/order-providers.js";
import { ordersContext, orderErrorResponse } from "../../src/order-http.js";
import { bindProviderOrder, orderByProvider, OrderError, paymentPending, reserveOrder } from "../../src/orders.js";

export async function onRequestPost(context) {
  try {
    const { db, env, request, test } = await ordersContext(context, "paypal");
    const { orderID, orderToken } = await parseJsonBody(request);
    if (typeof orderID !== "string" || typeof orderToken !== "string") throw new OrderError("Missing PayPal order reference.");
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
