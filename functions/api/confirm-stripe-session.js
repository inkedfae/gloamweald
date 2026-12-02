import { isLegacyStripeSession, recoverLegacyStripeOrder } from "../../src/legacy-stripe-order.js";
import { ordersContext } from "../../src/order-http.js";
import { recordStripeSession } from "../../src/order-providers.js";
import { orderByProvider, paymentPending } from "../../src/orders.js";
import {
  json,
  retrieveStripeCheckoutSession,
} from "../../src/checkout-shared.js";

/*
  Cloudflare Pages route:
  /functions/api/confirm-stripe-session.js -> /api/confirm-stripe-session

  The success page calls this after Stripe redirects back. It confirms payment
  status server-side before the browser clears the cart or shows success.
*/
export async function onRequestGet(context) {
  try {
    const sessionId = new URL(context.request.url).searchParams.get("session_id") || "";
    if (!/^cs_(?:test|live)_[a-z0-9_]{1,180}$/i.test(sessionId)) return json(400, { paid: false, error: paymentPending });
    const { db, env, test: preview } = await ordersContext(context, "stripe");
    if (sessionId.startsWith("cs_test_") !== preview) return json(400, { paid: false, error: paymentPending });
    const session = await retrieveStripeCheckoutSession(context.env, sessionId);

    if (session.id !== sessionId || session.status !== "complete" || session.payment_status !== "paid" || session.livemode !== !preview) {
      return json(400, {
        paid: false,
        error: "Stripe payment has not been confirmed as paid.",
        status: session.status || "",
        paymentStatus: session.payment_status || "",
      });
    }

    let order = isLegacyStripeSession(session) ? await recoverLegacyStripeOrder(db, env, session) : await orderByProvider(db, "stripe", sessionId);
    if (order && !order.payment_id) order = await recordStripeSession(db, env, order, session);
    if (order?.state !== "paid") {
      return json(409, { paid: false, error: paymentPending });
    }

    return json(200, {
      paid: true,
      provider: "stripe",
      sessionID: session.id,
      paymentIntent: session.payment_intent || "",
      test: session.livemode === false,
    });
  } catch (error) {
    return json(503, { paid: false, error: paymentPending });
  }
}

export function onRequest() {
  return json(405, { error: "Method not allowed" });
}
