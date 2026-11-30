import {
  assertCheckoutConfigured,
  json,
  paypalEnvironment,
  previewCheckoutEnabled,
  stripeCheckoutConfigured,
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
  let paypalConfigured = true;
  try {
    assertCheckoutConfigured(env, previewCheckout);
  } catch {
    paypalConfigured = false;
  }
  const stripeConfigured = stripeCheckoutConfigured(env, previewCheckout);

  return json(200, {
    configured: paypalConfigured,
    paypalConfigured,
    stripeConfigured,
    previewCheckout,
    ...(paypalConfigured ? { paypalClientId: env.PAYPAL_CLIENT_ID } : {}),
    currency: "AUD",
    paypalEnv: previewCheckout ? "sandbox" : paypalEnvironment(env),
    error: paypalConfigured ? "" : "PayPal checkout is not configured yet.",
    stripeError: stripeConfigured
      ? ""
      : "Stripe checkout is not fully configured in Cloudflare yet.",
  });
}

export function onRequest() {
  return json(405, { error: "Method not allowed" });
}
