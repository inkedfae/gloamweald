import { CURRENCY } from "../../src/money.js";
import { ordersContext } from "../../src/order-http.js";
import {
  checkoutRequestMode,
  json,
  paypalEnvironment,
  previewCheckoutEnabled,
} from "../../src/checkout-shared.js";

/*
  Cloudflare Pages route:
  /functions/api/checkout-config.js -> /api/checkout-config

  This endpoint returns only public checkout configuration.
  It must never return PAYPAL_CLIENT_SECRET, STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET, RESEND_API_KEY, or CONTACT_EMAIL.
*/
export async function onRequestGet(context) {
  const env = context.env || {};
  const previewCheckout = previewCheckoutEnabled(context);
  let paypalConfigured = false;
  let previewError = "";
  try {
    checkoutRequestMode(context);
  } catch (error) {
    previewError = error.message;
  }
  let stripeConfigured = false;
  try {
    await ordersContext(context, "stripe");
    stripeConfigured = true;
  } catch {}
  if (!previewError) {
    try {
      await ordersContext(context, "paypal");
      paypalConfigured = true;
    } catch {
      // PayPal can be unavailable even when Stripe is ready.
    }
  }

  return json(200, {
    configured: paypalConfigured,
    paypalConfigured,
    stripeConfigured,
    previewCheckout,
    ...(paypalConfigured ? { paypalClientId: env.PAYPAL_CLIENT_ID } : {}),
    currency: CURRENCY,
    paypalEnv: previewCheckout ? "sandbox" : paypalEnvironment(env),
    error: paypalConfigured ? "" : previewError || "PayPal checkout is not configured yet.",
    stripeError: stripeConfigured
      ? ""
      : previewError || "Stripe checkout is not fully configured in Cloudflare yet.",
  });
}

export function onRequest() {
  return json(405, { error: "Method not allowed" });
}
