import { isLegacyStripeSession, recoverLegacyStripeOrder } from "../../src/legacy-stripe-order.js";
import { ordersContext } from "../../src/order-http.js";
import { reconcileOrder } from "../../src/order-providers.js";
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
    const { db, env, test: preview } = await ordersContext(context, "stripe");
    const sessionId = new URL(context.request.url).searchParams.get("session_id") || "";
    const session = await retrieveStripeCheckoutSession(context.env, sessionId);

    if (session.status !== "complete" || session.payment_status !== "paid" || (preview && session.livemode !== false)) {
      return json(400, {
        paid: false,
        error: "Stripe payment has not been confirmed as paid.",
        status: session.status || "",
        paymentStatus: session.payment_status || "",
      });
    }

    const order = isLegacyStripeSession(session) ? await recoverLegacyStripeOrder(db, env, session) : await orderByProvider(db, "stripe", sessionId);
    if (!order || (await reconcileOrder(db, env, order)).state !== "paid") {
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
