import { normaliseOrder } from "./checkout-order.js";
import { checkoutRequestMode, json, parseJsonBody, requireEnv } from "./checkout-shared.js";
import { assertDatabaseMode, checkoutUnavailable, isCheckoutKey, OrderError, orderDatabase, reserveOrder } from "./orders.js";
import { startProviderCheckout } from "./order-providers.js";
import { discountForCheckout } from "./order-discounts.js";

export async function ordersContext(context, provider) {
  const { env, request } = context;
  const test = checkoutRequestMode(context);
  const db = orderDatabase(env, test);
  if (provider === "paypal") {
    requireEnv(env, "PAYPAL_CLIENT_ID");
    requireEnv(env, "PAYPAL_CLIENT_SECRET");
    requireEnv(env, "PAYPAL_WEBHOOK_ID");
    if (env.PAYPAL_ENV !== (test ? "sandbox" : "live")) throw new OrderError(checkoutUnavailable, 503);
  }
  if (provider === "stripe") {
    const key = requireEnv(env, "STRIPE_SECRET_KEY");
    requireEnv(env, "STRIPE_WEBHOOK_SECRET");
    if (!new RegExp(`^(sk|rk)_${test ? "test" : "live"}_`).test(key)) throw new OrderError(checkoutUnavailable, 503);
  }
  await assertDatabaseMode(db, env.ORDER_MODE);
  return { env, request, db, test };
}

export function orderErrorResponse(error, fallback = checkoutUnavailable) {
  return error instanceof OrderError
    ? json(error.status, { error: error.message, ...(error.restart ? { restart: true } : {}) })
    : json(503, { error: fallback });
}

export function createCheckout(provider, validateOrder = normaliseOrder) {
  return async (context) => {
    try {
      let input;
      try {
        input = await parseJsonBody(context.request);
        if (!isCheckoutKey(input.checkoutKey)) throw new Error("Refresh the cart before starting checkout.");
      } catch (error) {
        throw new OrderError(error.message);
      }
      const { db, env, request, test } = await ordersContext(context, provider);
      const discount = await discountForCheckout(db, input.discount, input.checkoutKey, env.ORDER_MODE);
      let order;
      try {
        order = validateOrder(input, { preview: test, discount });
      } catch (error) {
        throw new OrderError(error.message);
      }
      const saved = await reserveOrder(db, order, provider, input.checkoutKey, test);
      const result = await startProviderCheckout(db, env, saved, new URL(request.url).origin, test);
      return json(200, provider === "paypal" ? { id: result.id, orderToken: saved.checkout_key } : result);
    } catch (error) {
      return orderErrorResponse(error);
    }
  };
}

export function identifyWebhook(event) {
  if (typeof event?.id !== "string" || typeof event?.type !== "string" ||
      event.id.length > 150 || event.type.length > 150) throw new OrderError("Invalid event.");
}
