import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { onRequestPost as capturePayPal } from "../functions/api/capture-paypal-order.js";
import { onRequestGet as checkoutConfig } from "../functions/api/checkout-config.js";
import { onRequestGet as confirmStripe } from "../functions/api/confirm-stripe-session.js";
import { onRequestPost as createPayPal } from "../functions/api/create-paypal-order.js";
import { onRequestPost as createStripe } from "../functions/api/create-stripe-session.js";
import { onRequestPost as stripeWebhook } from "../functions/api/stripe-webhook.js";
import { normaliseOrder } from "../src/checkout-order.js";

const previewHost = "https://preview.gloamweald.pages.dev";
const liveHost = "https://gloamweald.com";
const env = {
  CATALOG_PREVIEW_CHECKOUT: "true",
  PAYPAL_CLIENT_ID: "mock-client-id",
  PAYPAL_CLIENT_SECRET: "mock-client-secret",
  PAYPAL_ENV: "sandbox",
  STRIPE_SECRET_KEY: "sk_test_mock",
  STRIPE_WEBHOOK_SECRET: "whsec_mock",
  RESEND_API_KEY: "mock-email-key",
  CONTACT_EMAIL: "merchant@example.test",
  CHECKOUT_TEST_EMAIL: "preview@example.test",
};
const input = {
  items: [{
    productId: "functional-wallet-chain-product",
    quantity: 1,
    price: 0,
    selections: {
      length: { value: 70, priceDelta: 0 },
      pendant: { id: "none", priceDelta: -999 },
    },
  }],
  shippingId: "au-express",
  customer: {
    name: "Test Customer",
    email: "buyer@example.test",
    address1: "1 Test Street",
    city: "Brisbane",
    state: "QLD",
    postcode: "4000",
    country: "AU",
  },
};

function context(route, { host = previewHost, body, headers, environment = env } = {}) {
  return {
    env: environment,
    request: new Request(host + route, body === undefined
      ? { headers }
      : { method: "POST", body: JSON.stringify(body), headers }),
  };
}

test("preview is a server opt-in and never applies to the main site", async () => {
  for (const [host, expected] of [
    [previewHost, true],
    ["http://localhost:8788", true],
    ["https://gloamweald.pages.dev", false],
    [liveHost, false],
  ]) {
    const response = await checkoutConfig(context("/api/checkout-config", { host }));
    const body = await response.json();
    assert.equal(body.previewCheckout, expected);
    assert.equal(body.paypalEnv, "sandbox");
    assert.equal(body.paypalClientId, env.PAYPAL_CLIENT_ID);
    assert.ok(!Object.values(body).includes(env.PAYPAL_CLIENT_SECRET));
    assert.ok(!Object.values(body).includes(env.STRIPE_SECRET_KEY));
    assert.ok(!Object.values(body).includes(env.CHECKOUT_TEST_EMAIL));
  }

  const environment = { ...env, CATALOG_PREVIEW_CHECKOUT: undefined };
  const off = await checkoutConfig(context("/api/checkout-config", { environment }));
  assert.equal((await off.json()).previewCheckout, false);
});

test("production rejects test, archived and placeholder products before contacting providers", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Production should not contact a payment provider for these products.");
  });

  for (const productId of ["functional-wallet-chain-product", "bonelink-wallet-chain", "half-persian-wallet-chain"]) {
    const body = { ...input, items: [{ ...input.items[0], productId }] };
    const paypal = await createPayPal(context("/api/create-paypal-order", { host: liveHost, body }));
    const stripe = await createStripe(context("/api/create-stripe-session", { host: liveHost, body }));
    assert.equal(paypal.status, 400);
    assert.equal(stripe.status, 400);
  }
  assert.equal(request.mock.callCount(), 0);
});

test("preview refuses live provider credentials before any payment request", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Preview should not use live credentials.");
  });
  const environment = { ...env, PAYPAL_ENV: "live", STRIPE_SECRET_KEY: "sk_live_mock" };
  const config = await checkoutConfig(context("/api/checkout-config", { environment }));
  const configBody = await config.json();
  assert.equal(configBody.previewCheckout, true);
  assert.equal(configBody.paypalConfigured, false);
  assert.equal(configBody.stripeConfigured, false);
  assert.equal(configBody.paypalClientId, undefined);

  const paypal = await createPayPal(context("/api/create-paypal-order", { environment, body: input }));
  const stripe = await createStripe(context("/api/create-stripe-session", { environment, body: input }));
  assert.match((await paypal.json()).error, /sandbox credentials/);
  assert.match((await stripe.json()).error, /Stripe test key/);
  assert.equal(request.mock.callCount(), 0);
});

test("server derives finished length surcharge, clasp, pendant and shipping from catalogue", () => {
  const order = normaliseOrder(input, { preview: true });
  assert.equal(order.items[0].unitAmount, 11);
  assert.equal(order.shipping.amount, 13.95);
  assert.equal(order.total.toFixed(2), "24.95");
  assert.match(order.items[0].selections.clasp.id, /carabiner/);
  assert.equal(order.items[0].selections.pendant.id, "none");

  for (const [key, value, error] of [
    ["length", 71, /valid finished length/],
    ["clasp", "invalid-hardware", /compatible clasp/],
    ["pendant", "invalid-pendant", /valid pendant/],
  ]) {
    const selections = { ...input.items[0].selections, [key]: value };
    const orderInput = { ...input, items: [{ ...input.items[0], selections }] };
    assert.throws(() => normaliseOrder(orderInput, { preview: true }), error);
  }

  for (const [productId, pendant] of [
    ["half-persian-wallet-chain", "sword"],
    ["full-flat-persian-wallet-chain", "raven-skull"],
  ]) {
    const orderInput = { ...input, items: [{ productId, selections: { length: 70 } }] };
    const [item] = normaliseOrder(orderInput, { preview: true }).items;
    assert.equal(item.selections.pendant.id, pendant);
    assert.equal(item.unitAmount, 11);
  }

  const archived = { ...input, items: [{ ...input.items[0], productId: "bonelink-wallet-chain" }] };
  assert.throws(() => normaliseOrder(archived, { preview: true }), /unknown product/);
});

test("PayPal sandbox creates and captures a configured order with test-only email routing", async (t) => {
  let captureStatus = "PENDING";
  let captureCurrency = "AUD";
  let captureAmount = "24.95";
  const emails = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api-m.sandbox.paypal.com/v1/oauth2/token") {
      return Response.json({ access_token: "sandbox-token" });
    }
    if (url === "https://api-m.sandbox.paypal.com/v2/checkout/orders") {
      const order = JSON.parse(options.body).purchase_units[0];
      assert.equal(order.amount.value, "24.95");
      assert.match(order.items[0].name, /Functional Wallet Chain Product/);
      assert.match(order.items[0].name, /no pendant/i);
      return Response.json({ id: "FAKEPAYPALORDER" });
    }
    if (url === "https://api-m.sandbox.paypal.com/v2/checkout/orders/FAKEPAYPALORDER/capture") {
      return Response.json({
        id: "FAKEPAYPALORDER",
        purchase_units: [{ payments: { captures: [{
          id: "FAKECAPTURE",
          status: captureStatus,
          amount: { currency_code: captureCurrency, value: captureAmount },
        }] } }],
      });
    }
    if (url === "https://api.resend.com/emails") {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: "fake-email" });
    }
    throw new Error("Unexpected provider call");
  });

  const created = await createPayPal(context("/api/create-paypal-order", { body: input }));
  assert.equal(created.status, 200, await created.clone().text());
  const order = await created.json();
  const body = { orderID: order.id, orderToken: order.orderToken };
  const wrongEnvironment = await capturePayPal(context("/api/capture-paypal-order", { host: liveHost, body }));
  assert.equal(wrongEnvironment.status, 400);

  const pending = await capturePayPal(context("/api/capture-paypal-order", { body }));
  assert.equal(pending.status, 400);
  assert.equal(emails.length, 0);

  captureStatus = "COMPLETED";
  captureCurrency = "USD";
  assert.equal((await capturePayPal(context("/api/capture-paypal-order", { body }))).status, 400);
  captureCurrency = "AUD";
  captureAmount = "1.00";
  assert.equal((await capturePayPal(context("/api/capture-paypal-order", { body }))).status, 400);
  assert.equal(emails.length, 0);
  captureAmount = "24.95";

  const noEmail = await capturePayPal(context("/api/capture-paypal-order", {
    body,
    environment: { ...env, CHECKOUT_TEST_EMAIL: undefined },
  }));
  assert.equal(noEmail.status, 200);
  assert.equal((await noEmail.json()).test, true);
  assert.equal(emails.length, 0);

  const captured = await capturePayPal(context("/api/capture-paypal-order", { body }));
  assert.equal(captured.status, 200);
  assert.equal((await captured.json()).customerEmailSent, true);
  assert.equal(emails.length, 2);
  for (const email of emails) {
    assert.deepEqual(email.to, [env.CHECKOUT_TEST_EMAIL]);
    assert.match(email.subject, /TEST.*DO NOT FULFIL/);
    assert.match(email.text, /no pendant/i);
  }
});

test("Stripe test checkout, paid confirmation and signed webhook preserve configuration", async (t) => {
  const session = {
    id: "cs_test_fake",
    url: "https://checkout.stripe.com/mock",
    livemode: false,
    status: "complete",
    payment_status: "paid",
    payment_intent: "pi_test_fake",
    amount_total: 2495,
    metadata: {},
  };
  const emails = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api.stripe.com/v1/checkout/sessions") {
      assert.equal(options.headers.Authorization, "Bearer sk_test_mock");
      assert.equal(options.body.get("line_items[0][price_data][unit_amount]"), "1100");
      assert.equal(options.body.get("line_items[1][price_data][unit_amount]"), "1395");
      assert.match(options.body.get("line_items[0][price_data][product_data][name]"), /no pendant/i);
      session.metadata = Object.fromEntries(
        [...options.body].filter(([key]) => key.startsWith("metadata["))
          .map(([key, value]) => [key.slice("metadata[".length, -1), value]),
      );
      return Response.json(session);
    }
    if (url === "https://api.stripe.com/v1/checkout/sessions/cs_test_fake") {
      if (options.method === "POST") {
        for (const [key, value] of options.body) {
          session.metadata[key.slice("metadata[".length, -1)] = value;
        }
      }
      return Response.json(session);
    }
    if (url === "https://api.resend.com/emails") {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: "fake-email" });
    }
    throw new Error("Unexpected provider call");
  });

  const created = await createStripe(context("/api/create-stripe-session", { body: input }));
  assert.equal(created.status, 200, await created.clone().text());
  const confirmed = await confirmStripe(context("/api/confirm-stripe-session?session_id=cs_test_fake"));
  assert.equal(confirmed.status, 200);
  assert.equal((await confirmed.json()).test, true);

  const body = { type: "checkout.session.completed", livemode: false, data: { object: session } };
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET)
    .update(`${timestamp}.${JSON.stringify(body)}`).digest("hex");
  const headers = { "Stripe-Signature": `t=${timestamp},v1=${signature}` };

  const withoutEmail = await stripeWebhook(context("/api/stripe-webhook", {
    body,
    headers,
    environment: { ...env, CHECKOUT_TEST_EMAIL: undefined },
  }));
  assert.equal(withoutEmail.status, 200);
  assert.equal(emails.length, 0);

  const signedEvent = () => stripeWebhook(context("/api/stripe-webhook", { body, headers }));
  assert.equal((await signedEvent()).status, 200);
  assert.equal(emails.length, 2);
  for (const email of emails) {
    assert.deepEqual(email.to, [env.CHECKOUT_TEST_EMAIL]);
    assert.match(email.subject, /TEST.*DO NOT FULFIL/);
    assert.match(email.text, /no pendant/i);
  }

  // Replaying the original signed payload uses the metadata just written by fulfilment.
  const originalObject = { ...session, metadata: {} };
  body.data.object = originalObject;
  const replayTimestamp = Math.floor(Date.now() / 1000);
  const replaySignature = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET)
    .update(`${replayTimestamp}.${JSON.stringify(body)}`).digest("hex");
  const replay = await stripeWebhook(context("/api/stripe-webhook", {
    body,
    headers: { "Stripe-Signature": `t=${replayTimestamp},v1=${replaySignature}` },
  }));
  assert.equal(replay.status, 200);
  assert.equal(emails.length, 2);
});
