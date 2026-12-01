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
import { paypalOrderPayload, signOrder, stripeCheckoutSessionForm, verifyOrderToken } from "../src/checkout-shared.js";
import {
  CLASP_OPTIONS,
  claspOptionsForProduct,
  configuredBaseAmount,
  configuredCartLine,
  configuredUnitAmount,
  findLengthOption,
  normaliseProductConfiguration,
  productById,
  productDisplayPrice,
  GLOAMWEALD_PRODUCTS,
} from "../src/product-catalog.js";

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
      length: { value: 75, retailPrice: 0 },
      clasp: { id: "swivel-hook", priceDelta: -999 },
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

test("production rejects unknown and archived products before contacting providers", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Production should not contact a payment provider for these products.");
  });

  for (const productId of ["unknown-product", "bonelink-wallet-chain"]) {
    const body = { ...input, items: [{ ...input.items[0], productId }] };
    const paypal = await createPayPal(context("/api/create-paypal-order", { host: liveHost, body }));
    const stripe = await createStripe(context("/api/create-stripe-session", { host: liveHost, body }));
    assert.equal(paypal.status, 400);
    assert.equal(stripe.status, 400);
  }
  assert.equal(request.mock.callCount(), 0);
});

test("invalid shipping identifiers are rejected before contacting providers", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => assert.fail("Unexpected provider request"));
  for (const shippingId of ["unknown-shipping", "__proto__", "constructor"]) {
    const body = { ...input, shippingId };
    for (const endpoint of [createPayPal, createStripe]) {
      const result = await endpoint(context("/api/create-order", { host: liveHost, body }));
      assert.equal(result.status, 400);
      assert.match((await result.json()).error, /valid shipping method/);
    }
  }
  assert.equal(request.mock.callCount(), 0);
});

test("all published, orderable products use their catalogue prices", () => {
  const products = GLOAMWEALD_PRODUCTS.filter((product) => product.orderable && !product.placeholderPrice);
  assert.ok(products.length > 0);
  for (const product of products) {
    const [item] = normaliseOrder({ ...input, items: [{ productId: product.id }] }).items;
    assert.equal(item.selections.length.value, product.customisation.length.defaultValue);
    assert.equal(item.unitAmount, configuredBaseAmount(product, item.selections));
    if (product.type === "wallet-chains") {
      assert.deepEqual(product.customisation.length.options.map((option) => option.value), [45, 55, 65, 75]);
      assert.throws(() => normaliseOrder({
        ...input, items: [{ productId: product.id, selections: { extender: 5 } }],
      }), /Extenders are not available/);
    }
  }
});

test("the Functional Wallet Chain uses published wallet-chain prices and hardware", () => {
  const productId = "functional-wallet-chain-product";
  const product = productById(productId);
  assert.equal(product.publication, "published");
  assert.equal(productDisplayPrice(product), "$1–$4 AUD");
  assert.equal(product.customisation.length.defaultValue, 55);
  assert.equal(product.customisation.clasp.includedOptionId, "medium-carabiner");

  for (const [length, basePrice] of [[45, 1], [55, 2], [65, 3], [75, 4]]) {
    const selections = { length, clasp: "swivel-hook" };
    const cartLine = configuredCartLine({ productId, quantity: 1, selections });
    const [item] = normaliseOrder({ ...input, items: [cartLine] }).items;
    assert.equal(item.selections.length.retailPrice, basePrice);
    assert.equal(cartLine.price, basePrice + 1);
    assert.equal(item.unitAmount, cartLine.price);
    assert.match(item.name, /Swivel hook clasp and carabiner/);
    assert.equal(item.selections.pendant.id, "raven");
  }
});

test("price range sorts by actual prices and excludes option modifiers", () => {
  const product = structuredClone(productById("half-persian-bracelet-standard"));
  product.customisation.length.options = [
    { value: 16, label: "16 cm", retailPrice: 25.5 },
    { value: 17, label: "17 cm", retailPrice: 11 },
    { value: 19, label: "19 cm", retailPrice: 18 },
  ];
  assert.equal(productDisplayPrice(product), "$11–$25.50 AUD");
  const configuration = normaliseProductConfiguration(product, { length: 16, extender: 7 });
  assert.equal(configuredUnitAmount(product, configuration), 27.5);
  product.customisation.length.options[0].retailPrice = 10;
  assert.equal(productDisplayPrice(product), "$10–$18 AUD");
  product.customisation.length.options = [product.customisation.length.options[2]];
  assert.equal(productDisplayPrice(product), "$18.00 AUD");
});

test("a hosted draft without sandbox opt-in cannot create a payment", async (t) => {
  const environment = { ...env, CATALOG_PREVIEW_CHECKOUT: undefined, PAYPAL_ENV: "live", STRIPE_SECRET_KEY: "sk_live_mock" };
  const request = t.mock.method(globalThis, "fetch", async () => assert.fail("Unexpected provider request"));
  const body = { ...input, items: [{ productId: "half-persian-bracelet-light" }] };
  for (const endpoint of [createStripe, createPayPal]) {
    const result = await endpoint(context("/api/create-order", { environment, body }));
    assert.match((await result.json()).error, /enable sandbox checkout/);
  }
  assert.equal(request.mock.callCount(), 0);
});

test("production checkout creates provider requests using the selected retail price", async (t) => {
  const environment = { ...env, PAYPAL_ENV: "live", STRIPE_SECRET_KEY: "sk_live_mock" };
  const selections = { length: { value: 22, retailPrice: 0.01 }, extender: { value: 7, priceDelta: 0 } };
  const body = { ...input, items: [{ productId: "half-persian-bracelet-light", selections }, ...input.items] };
  const providerRequests = t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api-m.paypal.com/v1/oauth2/token") {
      return Response.json({ access_token: "mock-token" });
    }
    if (url === "https://api-m.paypal.com/v2/checkout/orders") {
      const [purchase] = JSON.parse(options.body).purchase_units;
      assert.equal(purchase.items[0].unit_amount.value, "82.00");
      assert.equal(purchase.items[1].unit_amount.value, "5.00");
      assert.match(purchase.items[1].name, /Swivel hook clasp and carabiner/);
      return Response.json({ id: "MOCKRETAILORDER" });
    }
    assert.equal(url, "https://api.stripe.com/v1/checkout/sessions");
    const fields = new URLSearchParams(options.body);
    assert.equal(fields.get("line_items[0][price_data][unit_amount]"), "8200");
    assert.equal(fields.get("line_items[1][price_data][unit_amount]"), "500");
    assert.match(fields.get("line_items[1][price_data][product_data][name]"), /Swivel hook clasp and carabiner/);
    return Response.json({ id: "cs_live_mock", url: "https://checkout.stripe.com/mock" });
  });

  for (const endpoint of [createStripe, createPayPal]) {
    const result = await endpoint(context("/api/create-order", { host: liveHost, environment, body }));
    assert.equal(result.status, 200, await result.text());
  }
  assert.equal(providerRequests.mock.callCount(), 3);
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

test("server derives absolute length price, clasp, pendant and shipping from catalogue", () => {
  const order = normaliseOrder(input, { preview: true });
  assert.equal(order.items[0].unitAmount, 5);
  assert.equal(order.shipping.amount, 13.95);
  assert.equal(order.total.toFixed(2), "18.95");
  assert.equal(order.items[0].selections.clasp.id, "swivel-hook");
  assert.equal(order.items[0].selections.pendant.id, "none");

  for (const [key, value, error] of [
    ["length", 70, /valid finished length/],
    ["clasp", "invalid-hardware", /compatible clasp/],
    ["pendant", "invalid-pendant", /valid pendant/],
  ]) {
    const selections = { ...input.items[0].selections, [key]: value };
    const orderInput = { ...input, items: [{ ...input.items[0], selections }] };
    assert.throws(() => normaliseOrder(orderInput, { preview: true }), error);
  }

  for (const [productId, pendant, price] of [
    ["half-persian-wallet-chain", "sword", 127],
    ["full-flat-persian-wallet-chain", "raven-skull", 218],
  ]) {
    const orderInput = { ...input, items: [{ productId, selections: { length: 75 } }] };
    const [item] = normaliseOrder(orderInput, { preview: true }).items;
    assert.equal(item.selections.pendant.id, pendant);
    assert.equal(item.unitAmount, price);
  }

  const archived = { ...input, items: [{ ...input.items[0], productId: "bonelink-wallet-chain" }] };
  assert.throws(() => normaliseOrder(archived, { preview: true }), /unknown product/);
});

test("necklace size and optional extender stay exact from cart to payment records", async () => {
  const productId = "half-persian-necklace-standard";
  const necklace = productById(productId);
  const priceForLength = findLengthOption(necklace, 56).retailPrice;
  const selections = { length: { value: 56, priceDelta: 0 }, extender: { value: 7, priceDelta: 0 } };
  const cartLine = configuredCartLine({ productId, quantity: 2, selections });
  const restoredLine = configuredCartLine(cartLine);
  assert.equal(restoredLine.key, cartLine.key);
  assert.equal(restoredLine.selections.length.value, 56);
  assert.equal(restoredLine.selections.extender.lengthCm, 7);
  assert.equal(restoredLine.price, priceForLength + 1);
  assert.equal(restoredLine.lineTotal, 2 * (priceForLength + 1));

  const { items: [line], ...orderDetails } = normaliseOrder({
    ...input,
    items: [restoredLine],
  }, { preview: true });
  assert.equal(line.cartKey, cartLine.key);
  assert.deepEqual(line.selections, cartLine.selections);
  assert.equal(line.unitAmount, priceForLength + 1);
  assert.match(line.name, /56 cm.*7 cm.*extender/i);

  const order = { ...orderDetails, items: [line] };
  const [purchase] = paypalOrderPayload(order).purchase_units;
  assert.equal(purchase.items[0].unit_amount.value, (priceForLength + 1).toFixed(2));
  assert.match(purchase.items[0].name, /56 cm.*7 cm.*extender/i);
  const token = await signOrder(env, order);
  assert.deepEqual((await verifyOrderToken(env, token)).items[0].selections, cartLine.selections);

  const stripe = stripeCheckoutSessionForm(order, {
    successUrl: previewHost + "/success.html",
    cancelUrl: previewHost + "/cart.html",
  });
  assert.equal(stripe.get("line_items[0][price_data][unit_amount]"), String(Math.round((priceForLength + 1) * 100)));
  assert.match(stripe.get("line_items[0][price_data][product_data][name]"), /56 cm.*7 cm.*extender/i);
  assert.match(stripe.get("metadata[items_1]"), /56 cm.*7 cm.*extender/i);

  const withoutExtender = configuredCartLine({ productId, selections: { length: 56 } });
  assert.equal(withoutExtender.price, priceForLength);
  assert.equal(withoutExtender.selections.extender.selected, false);
  assert.notEqual(withoutExtender.key, cartLine.key);

  const freeExtender = configuredCartLine({ productId, selections: { length: 56, extender: 5 } });
  assert.equal(freeExtender.price, priceForLength);
  assert.equal(freeExtender.selections.extender.lengthCm, 5);
  assert.notEqual(freeExtender.key, withoutExtender.key);

  for (const [invalid, message] of [
    [{ length: 50 }, /valid finished length/],
    [{ length: 51, extender: 6 }, /valid extender length/],
  ]) {
    assert.throws(() => normaliseOrder({
      ...input,
      items: [{ productId, selections: invalid }],
    }, { preview: true }), message);
  }
});

test("checkout respects configured clasp choices, prices and extender compatibility", () => {
  for (const product of GLOAMWEALD_PRODUCTS) {
    const clasp = product.customisation?.clasp;
    if (!clasp?.enabled || !product.orderable || product.placeholderPrice) continue;
    const options = claspOptionsForProduct(product);
    assert.equal(options[0].id, clasp.includedOptionId);
    assert.equal(options[0].priceDelta, 0);
    assert.deepEqual(options.map(({ id }) => id).sort(), [...clasp.allowedOptionIds].sort());
    const orderWith = (selections) => normaliseOrder({
      ...input,
      items: [{ productId: product.id, selections }],
    }).items[0];
    const base = orderWith({}).unitAmount;

    for (const alternative of options.slice(1)) {
      const selections = { clasp: alternative.id };
      const configured = clasp.optionOverrides?.[alternative.id];
      const globalOption = CLASP_OPTIONS[alternative.id];
      assert.equal(orderWith(selections).unitAmount, base + (configured?.priceDelta ?? globalOption.priceDelta));
      if ((configured?.supportsExtender ?? globalOption.supportsExtender) === false) {
        for (const { value } of product.customisation.extender?.options || []) {
          assert.throws(() => orderWith({ ...selections, extender: value }), /not available with this clasp/);
        }
      }
    }
  }
});

test("verified necklace construction chooses whole repeats within tolerance", () => {
  const necklace = structuredClone(productById("half-persian-necklace-standard"));
  const length = necklace.customisation.length;
  length.construction = {
    wovenBaseCm: 0.5,
    repeatCm: 0.7,
    hardwareCm: 1.2,
    toleranceCm: 0.4,
  };

  const configuration = normaliseProductConfiguration(necklace, { length: 51 });
  assert.equal(configuration.length.value, 51);
  assert.deepEqual(configuration.length.build, {
    repeats: 70,
    wovenCm: 49.5,
    hardwareCm: 1.2,
    finishedCm: 50.7,
  });

  length.construction.toleranceCm = 0.2;
  assert.throws(() => normaliseProductConfiguration(necklace, { length: 51 }), /finishing tolerance/);

  length.construction.hardwareCmByClasp = { [configuration.clasp.id]: 1.5 };
  assert.equal(normaliseProductConfiguration(necklace, { length: 51 }).length.build.finishedCm, 51);
});

test("PayPal sandbox creates and captures a configured order with test-only email routing", async (t) => {
  let captureStatus = "PENDING";
  let captureCurrency = "AUD";
  let captureAmount = "18.95";
  const emails = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api-m.sandbox.paypal.com/v1/oauth2/token") {
      return Response.json({ access_token: "sandbox-token" });
    }
    if (url === "https://api-m.sandbox.paypal.com/v2/checkout/orders") {
      const order = JSON.parse(options.body).purchase_units[0];
      assert.equal(order.amount.value, "18.95");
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
  const forged = [
    { ...body, orderID: "OTHERPAYPALORDER" },
    { ...body, orderToken: `${order.orderToken}.extra` },
    { ...body, orderToken: order.orderToken.replace(/\.[^.]+$/, ".invalid-signature") },
  ];
  for (const attempt of forged) {
    const result = await capturePayPal(context("/api/capture-paypal-order", { body: attempt }));
    assert.equal(result.status, 400);
  }
  assert.equal(emails.length, 0);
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
  captureAmount = "18.95";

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
    amount_total: 1895,
    metadata: {},
  };
  const emails = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api.stripe.com/v1/checkout/sessions") {
      assert.equal(options.headers.Authorization, "Bearer sk_test_mock");
      assert.equal(options.body.get("line_items[0][price_data][unit_amount]"), "500");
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

  const altered = await stripeWebhook(context("/api/stripe-webhook", {
    body: { ...body, type: "checkout.session.async_payment_succeeded" },
    headers,
  }));
  assert.equal(altered.status, 400);
  assert.equal(emails.length, 0);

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

test("Stripe confirmations include every item when the cart exceeds the metadata summary", async (t) => {
  const items = [];
  for (const length of [45, 55, 65, 75]) {
    for (const clasp of ["medium-carabiner", "swivel-hook"]) {
      for (const pendant of ["raven", "none"]) {
        items.push({ productId: "functional-wallet-chain-product", selections: { length, clasp, pendant } });
      }
    }
  }
  for (const length of [16, 17, 18, 19, 20, 21, 22]) {
    for (const clasp of ["carabiner", "bayonet"]) {
      items.push({ productId: "half-persian-bracelet-heavy", selections: { length, clasp } });
    }
  }

  const body = { ...input, items };
  const expected = normaliseOrder(body, { preview: true });
  const finalItem = expected.items.at(-1);
  const session = {
    id: "cs_test_large_cart",
    url: "https://checkout.stripe.com/mock",
    livemode: false,
    status: "complete",
    payment_status: "paid",
    amount_total: Math.round(expected.total * 100),
    metadata: {},
  };
  const paidLines = [
    { description: expected.shipping.label, quantity: 1, amount_total: Math.round(expected.shipping.amount * 100), currency: "aud" },
    ...expected.items.map((item) => ({
      description: item.name,
      quantity: item.quantity,
      amount_total: Math.round(item.lineTotal * 100),
      currency: "aud",
    })),
  ];
  let linesAvailable = false;
  const emails = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api.stripe.com/v1/checkout/sessions") {
      for (const [key, value] of options.body) {
        if (key.startsWith("metadata[")) session.metadata[key.slice(9, -1)] = value;
      }
      assert.equal(session.metadata.order_item_count, String(expected.items.length));
      assert.equal(session.metadata.items_1, undefined);
      return Response.json(session);
    }
    if (url === "https://api.stripe.com/v1/checkout/sessions/cs_test_large_cart/line_items?limit=100") {
      return Response.json({ data: linesAvailable ? paidLines : paidLines.slice(0, -1), has_more: false });
    }
    if (url === "https://api.stripe.com/v1/checkout/sessions/cs_test_large_cart") {
      if (options.method === "POST") {
        for (const [key, value] of options.body) session.metadata[key.slice(9, -1)] = value;
      }
      return Response.json(session);
    }
    if (url === "https://api.resend.com/emails") {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: "fake-email" });
    }
    throw new Error("Unexpected provider call");
  });

  const created = await createStripe(context("/api/create-stripe-session", { body }));
  assert.equal(created.status, 200, await created.clone().text());
  const event = { type: "checkout.session.completed", livemode: false, data: { object: structuredClone(session) } };
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET)
    .update(`${timestamp}.${JSON.stringify(event)}`).digest("hex");
  const headers = { "Stripe-Signature": `t=${timestamp},v1=${signature}` };
  const sendEvent = () => stripeWebhook(context("/api/stripe-webhook", { body: event, headers }));

  assert.equal((await sendEvent()).status, 500);
  assert.equal(emails.length, 0);
  linesAvailable = true;
  assert.equal((await sendEvent()).status, 200);
  assert.equal(emails.length, 2);

  for (const email of emails) {
    assert.ok(email.text.includes(finalItem.name));
    assert.ok(email.text.includes(expected.items[0].name));
    assert.ok(!email.text.includes(`1 x ${expected.shipping.label}`));
  }
  assert.equal((await sendEvent()).status, 200);
  assert.equal(emails.length, 2);
});
