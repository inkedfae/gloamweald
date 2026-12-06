import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHmac, randomUUID } from "node:crypto";
import { createCheckout } from "../src/order-http.js";
import { stripeCheckoutSessionForm } from "../src/checkout-shared.js";
import { normaliseOrder } from "../src/checkout-order.js";
import { GLOAMWEALD_PRODUCTS, canPurchaseProduct } from "../src/product-catalog.js";
import { onRequestPost as capture } from "../functions/api/capture-paypal-order.js";
import { onRequestPost as lookupDiscount } from "../functions/api/discount-code.js";
import { onRequestPost as stripeWebhook } from "../functions/api/stripe-webhook.js";
import { onRequestPost as paypalWebhook } from "../functions/api/paypal-webhook.js";
import { onRequestPost as resendWebhook } from "../functions/api/resend-webhook.js";
import { onRequest as admin } from "../functions/orders-admin/index.js";
import { deliverDueNotifications, resendNotification } from "../src/order-notifications.js";
import { sendSavedOrderNotification } from "../src/customer-order-emails.js";
import { sweepProviderActivity } from "../src/order-reconciliation.js";
import { reconcileDueOrders } from "../src/order-providers.js";

const migrations = new URL("../migrations/", import.meta.url);
const migration = fs.readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort()
  .map((name) => fs.readFileSync(new URL(name, migrations), "utf8")).join("\n");
function sqlite(mode = "test") {
  const sql = new DatabaseSync(":memory:");
  sql.exec(migration);
  sql.prepare("INSERT INTO order_environment VALUES (1, ?)").run(mode);
  let down = false;
  function prepare(text) {
    return { bind: (...values) => ({
      first: async () => { if (down) throw new Error("Database unavailable"); return sql.prepare(text).get(...values) ?? null; },
      all: async () => { if (down) throw new Error("Database unavailable"); return { results: sql.prepare(text).all(...values) }; },
      run: async () => {
        if (down) throw new Error("Database unavailable");
        return { meta: sql.prepare(text).run(...values) };
      },
    }) };
  }
  return { prepare, sql, outage: (value) => { down = value; },
    async batch(statements) {
      sql.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sql.exec("COMMIT");
        return results;
      } catch (error) { sql.exec("ROLLBACK"); throw error; }
    } };
}

const requestHost = "http://localhost:8788";
const createPaypal = createCheckout("paypal", fixture);
const createStripe = createCheckout("stripe", fixture);

function fixture() {
  return {
    reference: "ORDER-" + randomUUID().slice(0, 12), createdAt: new Date().toISOString(),
    currency: "AUD", subtotal: 50, total: 60.95, shippingId: "au-standard",
    shipping: { amount: 10.95, label: "Tracked shipping", requiresAddress: true },
    customer: {name: "Test Buyer", email: "buyer@example.test", phone: "000", address1: "1 Test Street", city: "Brisbane", state: "QLD", postcode: "4000", country: "AU"},
    notes: "Place in mailbox", items: [{
      id: "fixture", name: "Fixture - 55 cm · Swivel", productName: "Fixture", quantity: 1, unitAmount: 50, lineTotal: 50,
      selections: {length:{value:55, label:"55 cm", retailPrice:49}, clasp:{id:"swivel", label:"Swivel", priceDelta:1}},
    }],
  };
}

function context(db, body, headers, { live = false } = {}) {
  return {
    request: new Request(live ? "https://gloamweald.com/api" : requestHost, {
      method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env: {
      ORDER_DB: db, ORDER_MODE: live ? "live" : "test", CATALOG_PREVIEW_CHECKOUT: "true",
      PAYPAL_ENV: live ? "live" : "sandbox", PAYPAL_CLIENT_ID: "test", PAYPAL_CLIENT_SECRET: "test", PAYPAL_WEBHOOK_ID: "TEST",
      STRIPE_SECRET_KEY: live ? "sk_live_fixture" : "sk_test_fixture", STRIPE_WEBHOOK_SECRET: "whsec_fixture",
      RESEND_WEBHOOK_SECRET: "whsec_" + Buffer.from("test-webhook-key").toString("base64"),
      CHECKOUT_TEST_EMAIL: "test-recipient@example.test",
    },
  };
}

function stripeEvent(db, object, { id = "evt_paid", timestamp = Math.floor(Date.now() / 1000), type = "checkout.session.completed", live = false } = {}) {
  const raw = JSON.stringify({ id, type, livemode: live, data: { object } });
  const sig = createHmac("sha256", "whsec_fixture").update(timestamp + "." + raw).digest("hex");
  return stripeWebhook(context(db, raw, { "stripe-signature": `t=${timestamp},v1=${sig}` }, { live }));
}

const rows = (db, table) => db.sql.prepare("SELECT * FROM " + table).all();

function stripeFormTotal(form) {
  return [...form].reduce((total, [key, value]) => {
    const prefix = key.match(/^line_items\[\d+\](?=\[price_data\]\[unit_amount\]$)/)?.[0];
    return prefix ? total + Number(value) * Number(form.get(`${prefix}[quantity]`)) : total;
  }, 0);
}

test("Stripe splits quantity groups when cent rounding requires it and keeps the exact saved total", () => {
  const order = {
    ...fixture(),
    items: [{ name: "Three rings", quantity: 3, unitAmount: 14.98, lineTotal: 44.94 },
      { name: "Two pins", quantity: 2, unitAmount: 7.49, lineTotal: 14.98 }],
    subtotal: 59.92, discount: { code: "FIXTURE15", percent: 15, amount: 8.99 }, total: 61.88,
  };
  const form = stripeCheckoutSessionForm(order, {});
  assert.equal(stripeFormTotal(form), 6188);
  assert.equal(form.get("line_items[0][quantity]"), "2");
  assert.equal(form.get("line_items[0][price_data][unit_amount]"), "1273");
  assert.equal(form.get("line_items[1][quantity]"), "1");
  assert.equal(form.get("line_items[1][price_data][unit_amount]"), "1274");
});

test("both providers charge the saved discount, while checkout rejects manipulated and stale rates", async (t) => {
  const db = sqlite();
  const seed = db.sql.prepare("INSERT INTO discount_codes VALUES (?, ?, ?, 1, 'fixture', 1)");
  seed.run("FIXTURE15", 15, null);
  seed.run("EXPIRED15", 15, Date.now() - 1);
  const request = (data) => context(db, data);
  assert.deepEqual(await (await lookupDiscount(request({ code: "fixture15" }))).json(), { code: "FIXTURE15", percent: 15 });
  assert.equal((await lookupDiscount(request({ code: "EXPIRED15" }))).status, 400);
  assert.equal((await lookupDiscount(context(db, { code: "FIXTURE15" }, undefined, { live: true }))).status, 503);

  const product = GLOAMWEALD_PRODUCTS.find((product) => canPurchaseProduct(product));
  const items = [{ productId: product.id, quantity: 3 }];
  const details = { items, customer: fixture().customer, shippingId: "au-standard" };
  const undiscounted = normaliseOrder(details);
  const discountCents = Math.round(undiscounted.subtotal * 15);
  const expectedTotalCents = Math.round(undiscounted.total * 100) - discountCents;
  const calls = [];
  const emails = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api.resend.com/emails") {
      emails.push(JSON.parse(options.body));
      return Response.json({ id: "fixture-mail" });
    }
    if (url.endsWith("/v1/oauth2/token")) return Response.json({ access_token: "fixture" });
    if (url.endsWith("/v1/checkout/sessions")) {
      assert.equal(stripeFormTotal(options.body), expectedTotalCents);
      calls.push("stripe");
      return Response.json({ id: "cs_test_discount", livemode: false, url: "https://checkout.stripe.com/fixture" });
    }
    if (url.endsWith("/checkout/sessions/cs_test_discount")) {
      return Response.json({
        id: "cs_test_discount", livemode: false, status: "complete", amount_total: expectedTotalCents,
        currency: "aud", payment_status: "paid", payment_intent: "pi_test_discount",
        client_reference_id: rows(db, "orders").find((row) => row.provider === "stripe").reference,
      });
    }
    if (url.includes("/v2/checkout/orders/PAYPALDISCOUNT")) {
      const capturing = url.endsWith("/capture");
      const amount = { currency_code: "AUD", value: (expectedTotalCents / 100).toFixed(2) };
      return Response.json({
        id: "PAYPALDISCOUNT", status: capturing ? "COMPLETED" : "APPROVED",
        purchase_units: [{
          reference_id: rows(db, "orders").find((row) => row.provider === "paypal").reference,
          amount,
          ...(capturing && { payments: { captures: [{ id: "DISCOUNTCAPTURE", status: "COMPLETED", amount }] } }),
        }],
      });
    }
    assert.match(url, /sandbox\.paypal\.com\/v2\/checkout\/orders$/);
    const { amount } = JSON.parse(options.body).purchase_units[0];
    assert.equal(amount.breakdown.item_total.value, undiscounted.subtotal.toFixed(2));
    assert.equal(amount.breakdown.shipping.value, undiscounted.shipping.amount.toFixed(2));
    assert.equal(amount.breakdown.discount.value, (discountCents / 100).toFixed(2));
    assert.equal(amount.value, (expectedTotalCents / 100).toFixed(2));
    calls.push("paypal");
    return Response.json({ id: "PAYPALDISCOUNT" });
  });

  const stripe = createCheckout("stripe");
  const paypal = createCheckout("paypal");
  const checkoutKey = randomUUID();
  const paypalKey = randomUUID();
  const body = { ...details, checkoutKey, discount: { code: "fixture15", percent: 15, amount: 0 } };
  assert.equal((await stripe(request({ ...body, discount: { code: "FIXTURE15", percent: 99 } }))).status, 409);
  assert.equal(rows(db, "orders").length, 0);
  assert.equal((await stripe(request(body))).status, 200);
  assert.equal((await paypal(request({ ...body, checkoutKey: paypalKey }))).status, 200);
  db.sql.prepare("UPDATE discount_codes SET active = 0 WHERE code = 'FIXTURE15'").run();
  assert.equal((await lookupDiscount(request({ code: "FIXTURE15" }))).status, 400);
  assert.equal((await stripe(request({ ...body, checkoutKey: randomUUID() }))).status, 400);
  assert.equal((await stripe(request(body))).status, 200);
  assert.equal((await stripe(request({ ...body, discount: undefined }))).status, 409);
  assert.deepEqual(calls, ["stripe", "paypal"]);
  for (const row of rows(db, "orders")) {
    const saved = JSON.parse(row.snapshot);
    assert.deepEqual(saved.discount, { code: "FIXTURE15", percent: 15, amount: discountCents / 100 });
    assert.equal(saved.total, expectedTotalCents / 100);
    assert.equal(saved.shipping.amount, undiscounted.shipping.amount);
  }
  const saved = rows(db, "orders").find((row) => row.provider === "stripe");
  const payment = {
    id: "cs_test_discount", amount_total: expectedTotalCents, currency: "aud", payment_status: "paid",
    payment_intent: "pi_test_discount", client_reference_id: saved.reference,
  };
  assert.equal((await stripeEvent(db, payment)).status, 200);
  assert.equal((await capture(request({ orderID: "PAYPALDISCOUNT", orderToken: paypalKey }))).status, 200);
  const env = { ...request().env, CONTACT_EMAIL: "merchant@example.test", RESEND_API_KEY: "fixture" };
  for (const row of rows(db, "orders")) {
    assert.equal(row.state, "paid");
    await sendSavedOrderNotification(env, row, { recipient: "customer", generation: 0 });
  }
  assert.equal(emails.length, 2);
  for (const email of emails) {
    const discountLine = `Discount (15%): −$${(discountCents / 100).toFixed(2)} AUD`;
    assert.ok(email.text.includes(discountLine));
    assert.ok(email.html.includes(discountLine));
  }
});

test("checkout refuses to contact providers without durable storage or in the wrong environment", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => assert.fail("Unexpected provider call"));
  const db = sqlite();
  db.outage(true);
  assert.equal((await createStripe(context(db, {checkoutKey: randomUUID()}))).status, 503);
  assert.equal((await createPaypal(context(undefined, {checkoutKey: randomUUID()}))).status, 503);
  const crossed = context(db, {checkoutKey: randomUUID()}, undefined, {live: true});
  crossed.env.ORDER_MODE = "test";
  assert.equal((await createPaypal(crossed)).status, 503);
  db.outage(false);
  assert.equal((await createPaypal(context(db, {checkoutKey: randomUUID()}, undefined, {live:true}))).status, 503);
  assert.equal(fetch.mock.callCount(), 0);
});

test("Stripe payment survives an outage, duplicate events, full and partial email failure, and a bounce", async (t) => {
  const db = sqlite("live");
  const request = (body) => context(db, body, undefined, {live:true});
  let payment;
  const checkoutKey = randomUUID();
  const remote = t.mock.method(globalThis, "fetch", async (url, options) => {
    if (options.method === "POST") {
      assert.equal(rows(db, "orders").length, 1, "D1 snapshot exists before sending a payment request");
      assert.equal(options.body.get("metadata[address1]"), null);
      assert.equal(options.body.get("line_items[0][price_data][unit_amount]"), "5000");
      payment = {
        id: "cs_live_fixture", livemode: true, url: "https://checkout.stripe.com/test",
        client_reference_id: options.body.get("client_reference_id"),
        payment_status: "unpaid", status: "open", amount_total: 6095, currency: "aud", payment_intent: "pi_fixture",
      };
      return Response.json(payment);
    }
    return Response.json(payment);
  });
  assert.equal((await createStripe(request({checkoutKey}))).status, 200);
  assert.equal((await createStripe(request({checkoutKey}))).status, 200);
  assert.equal((await createPaypal(request({checkoutKey}))).status, 409);
  assert.equal(remote.mock.callCount(), 1);
  payment.status = "complete";
  payment.payment_status = "paid";
  db.outage(true);
  assert.equal((await stripeEvent(db, payment, {live:true})).status, 503);
  db.outage(false);
  db.sql.exec("UPDATE orders SET next_check = 0");
  await reconcileDueOrders(db, request().env);
  assert.equal((await stripeEvent(db, payment, {live:true})).status, 200);
  assert.equal((await stripeEvent(db, payment, {live:true})).status, 200);
  assert.equal((await stripeEvent(db, payment, { id: "evt_old", live:true, type: "checkout.session.expired" })).status, 200);
  assert.equal(rows(db, "orders")[0].state, "paid");
  assert.equal(JSON.parse(rows(db, "orders")[0].snapshot).items[0].selections.clasp.id, "swivel");
  assert.equal(rows(db, "notifications").length, 2);

  const fail = async () => { throw new Error("Provider outage"); };
  await deliverDueNotifications(db, request().env, fail);
  assert.deepEqual(rows(db, "notifications").map((n) => n.status), ["retry", "retry"]);
  db.sql.exec("UPDATE notifications SET next_attempt = 0");
  await deliverDueNotifications(db, request().env, async (_env, _row, job) => {
    if (job.recipient === "customer") return fail();
    return {id:"mock-merchant"};
  });
  assert.equal(rows(db, "notifications").find((n) => n.recipient === "merchant").status, "sent");
  assert.equal(rows(db, "notifications").find((n) => n.recipient === "customer").status, "retry");
  await resendNotification(db, rows(db, "orders")[0].reference, "customer", "owner");
  await deliverDueNotifications(db, request().env, async (_env, _row, job) => {
    assert.equal(job.recipient, "customer");
    return {id:"mock-customer"};
  });

  const eventTime = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({type:"email.bounced", created_at:new Date().toISOString(),data:{email_id:"mock-customer"}});
  const sig = createHmac("sha256", "test-webhook-key").update(`event-1.${eventTime}.${body}`).digest("base64");
  const webhook = () => resendWebhook(context(db, body, {
    "svix-id": "event-1", "svix-timestamp": String(eventTime), "svix-signature": "v1," + sig,
  }, {live:true}));
  assert.equal((await webhook()).status, 200);
  assert.equal((await webhook()).status, 200);
  assert.equal(rows(db, "email_events").length, 1);
  assert.equal(rows(db, "notifications").find((n) => n.recipient === "customer").status, "bounced");
});

test("PayPal reconciles an interrupted capture and a delayed signed event without charging again", async (t) => {
  const db = sqlite();
  let order;
  let captured = false;
  let captureRequests = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/v1/oauth2/token")) return Response.json({access_token:"token"});
    if (url.endsWith("/verify-webhook-signature")) return Response.json({verification_status:"SUCCESS"});
    if (url.endsWith("/v2/checkout/orders")) {
      const saved = rows(db, "orders")[0];
      assert.ok(saved.snapshot);
      assert.equal(JSON.parse(options.body).purchase_units[0].amount.value, "60.95");
      order = { id: "MOCK-PAYPAL", status: "APPROVED",
        purchase_units: [{ reference_id: saved.reference, amount: { value: "60.95", currency_code: "AUD" } }] };
      return Response.json(order);
    }
    if (url.endsWith("/capture")) {
      captureRequests++;
      captured = true;
      order.status = "COMPLETED";
      order.purchase_units[0].payments = { captures: [{ id: "CAPTURE-1", status: "COMPLETED", amount: { value: "60.95", currency_code: "AUD" } }] };
      throw new Error("Response was lost after capture");
    }
    if (url.endsWith("/MOCK-PAYPAL")) return Response.json(order);
    throw new Error("Unexpected mock request " + url);
  });

  const checkoutKey = randomUUID();
  const started = await createPaypal(context(db, {checkoutKey}));
  assert.equal(started.status, 200);
  assert.equal((await started.json()).orderToken, checkoutKey);
  const event = {id:"PAYPAL-1",event_type:"PAYMENT.CAPTURE.COMPLETED",resource:{supplementary_data:{related_ids:{order_id:"MOCK-PAYPAL"}}}};
  assert.equal((await capture(context(db, {orderToken:checkoutKey,orderID:"MOCK-PAYPAL"}))).status, 503);
  assert.ok(captured);
  assert.equal(rows(db, "orders")[0].state, "pending");
  assert.equal((await paypalWebhook(context(db, event))).status, 200);
  assert.equal((await paypalWebhook(context(db, event))).status, 200);
  assert.equal((await capture(context(db, {orderToken:checkoutKey,orderID:"MOCK-PAYPAL"}))).status, 200);
  assert.equal(captureRequests, 1);
  assert.equal(rows(db, "orders")[0].state, "paid");
  assert.deepEqual(rows(db, "notifications").map((row) => row.status), ["pending","pending"]);
  await deliverDueNotifications(db, context(db).env, async () => { throw new Error("Email outage"); });
  assert.equal(rows(db, "orders")[0].state, "paid");
  assert.deepEqual(rows(db, "notifications").map((row) => row.status), ["retry", "retry"]);
});

test("an unpaid PayPal approval does not trigger capture or create a fulfilment job", async (t) => {
  const db = sqlite();
  let approved;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.endsWith("/v1/oauth2/token")) return Response.json({ access_token: "token" });
    if (url.endsWith("/v2/checkout/orders")) {
      const ref = JSON.parse(options.body).purchase_units[0].reference_id;
      approved = { id: "MOCK-ABANDONED", status: "APPROVED", purchase_units: [{reference_id: ref}] };
      return Response.json(approved);
    }
    if (url.endsWith("/MOCK-ABANDONED")) return Response.json(approved);
    assert.fail("The Worker tried to charge an abandoned checkout.");
  });
  assert.equal((await createPaypal(context(db, {checkoutKey: randomUUID()}))).status, 200);
  db.sql.exec("UPDATE orders SET next_check = 0");
  await reconcileDueOrders(db, context(db).env);
  assert.equal(rows(db, "orders")[0].state, "pending");
  assert.equal(rows(db, "notifications").length, 0);
});

test("an authenticated provider sweep flags settled payments with no matching order", async (t) => {
  const db = sqlite();
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(url.startsWith("https://api.stripe.com/v1/checkout/sessions?"));
    return Response.json({ data:[{id:"cs_test_missing", client_reference_id:"GLOAM-UNKNOWN", payment_status:"paid", livemode:false}], has_more:false });
  });
  await sweepProviderActivity(db, context(db).env, "stripe");
  assert.match(rows(db, "provider_events")[0].issue, /could not be matched/);
  assert.equal(rows(db, "reconciliation_checkpoints").length, 1);
  assert.equal(rows(db, "orders").length, 0);
});

test("a verified expired session can be restarted without reusing its provider session", async (t) => {
  const db = sqlite();
  const checkoutKey = randomUUID();
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({id:"cs_test_expired", url:"https://checkout.stripe.com/test", livemode:false}));
  assert.equal((await createStripe(context(db, {checkoutKey}))).status, 200);
  db.sql.exec("UPDATE orders SET state = 'expired'");
  const result = await createStripe(context(db, {checkoutKey}));
  assert.equal(result.status, 409);
  assert.equal((await result.json()).restart, true);
  assert.equal(fetch.mock.callCount(), 1);
});

test("an unsigned dashboard request and a stale Stripe signature expose no private records", async () => {
  const db = sqlite();
  const response = await admin({request:new Request("https://gloamweald.com/orders-admin"),env:context(db).env});
  assert.equal(response.status, 403);
  assert.equal((await stripeEvent(db, {}, { timestamp: 1 })).status, 400);
  assert.equal(rows(db, "orders").length, 0);
});

test("an early refund is held atomically when the paid event eventually arrives", async (t) => {
  const db = sqlite("live");
  const checkoutKey = randomUUID();
  let paid;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    if (options?.method === "POST") {
      paid = {
        id: "cs_live_refunded", livemode: true, url: "https://checkout.stripe.com/test",
        client_reference_id: options.body.get("client_reference_id"), status: "complete",
        payment_status: "paid", amount_total: 6095, currency: "aud", payment_intent: "pi_refunded",
      };
    }
    return Response.json(paid);
  });
  assert.equal((await createStripe(context(db, { checkoutKey }, undefined, { live: true }))).status, 200);
  const refund = { id: "ch_refunded", payment_intent: paid.payment_intent, refunded: true };
  assert.equal((await stripeEvent(db, refund, { id: "refund-first", type: "charge.refunded", live: true })).status, 200);
  assert.match(rows(db, "provider_events")[0].issue, /awaits a matching/);
  for (let i = 0; i < 2; i++) {
    assert.equal((await stripeEvent(db, paid, { live: true })).status, 200);
  }
  assert.equal(rows(db, "orders")[0].state, "refunded");
  assert.equal(rows(db, "orders")[0].payment_id, "pi_refunded");
  assert.equal(rows(db, "notifications").length, 0);
  assert.equal(rows(db, "provider_events").find((row) => row.event_id === "refund-first").issue, null);
});

test("a missing Stripe credential does not stop sending notifications for recorded orders", async (t) => {
  const { default: worker } = await import("../workers/orders-worker.js");
  const db = sqlite("live");
  const ref = "worker-order";
  const snapshot = { ...fixture(), reference: ref };
  db.sql.prepare("INSERT INTO orders (reference, checkout_key, mode, provider, provider_id, payment_id, snapshot, state, created, next_check) VALUES (?, ?, 'live', 'paypal', 'P-123', 'CAP-123', ?, 'paid', 0, 0)").run(ref, randomUUID(), JSON.stringify(snapshot));
  db.sql.prepare("INSERT INTO notifications (reference, recipient, next_attempt) VALUES (?, 'customer', 0)").run(ref);
  const env = { ...context(db, {}, undefined, {live:true}).env, CONTACT_EMAIL: "merchant@example.test", RESEND_API_KEY: "test-only" };
  delete env.STRIPE_SECRET_KEY;
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(url);
    if (url.includes("/v1/oauth2/token")) return Response.json({ access_token: "test-token" });
    if (url.includes("/v1/notifications/webhooks-events")) return Response.json({ events: [] });
    if (url === "https://api.resend.com/emails") return Response.json({id:"message-test"});
    assert.fail("Unexpected provider");
  });
  await worker.scheduled(null, env);
  assert.ok(calls.includes("https://api.resend.com/emails"));
  assert.equal(rows(db,"notifications")[0].status,"sent");
});

test("request limits run before creating durable orders or calling the provider", async (t) => {
  const db = sqlite("live");
  const provider = t.mock.method(globalThis, "fetch", async () => assert.fail("Unexpected provider request"));
  const response = await createStripe(context(db, {checkoutKey:randomUUID(), notes:"x".repeat(65535)}, undefined, {live:true}));
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /too large/i);
  assert.equal(rows(db,"orders").length, 0);
  assert.equal(provider.mock.callCount(), 0);
});

test("legacy Stripe recovery keeps retired shipping details and resumes without duplicate emails", async (t) => {
  const db = sqlite();
  const session = {
    id: "cs_test_legacy", livemode: false, payment_status: "paid", status: "complete", payment_intent: "pi_legacy",
    currency: "aud", amount_total: 6395, created: Math.floor(Date.now() / 1000),
    metadata: {
      reference: "ORDER-LEGACY-1", customer_email: "buyer@example.test", shipping_id: "au-express",
      shipping_amount: "13.95", shipping_label: "Express tracked shipping", subtotal: "50",
      gloamweald_order_email_sent: "true", notes_1: "Leave ", notes_2: "in the mailbox",
    },
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(String(url), /\/line_items/);
    return Response.json({ data: [
      { description: "Bracelet – 19 cm · Swivel", quantity: 1, amount_total: 5000 },
      { description: "Express tracked shipping", quantity: 1, amount_total: 1395 },
    ], has_more: false });
  });
  const write = db.batch.bind(db);
  t.mock.method(db, "batch", async () => { throw new Error("Temporary write failure"); }, { times: 1 });
  const { recoverLegacyStripeOrder } = await import("../src/legacy-stripe-order.js");
  const { env } = context(db);
  await assert.rejects(recoverLegacyStripeOrder(db, env, session), /Temporary write failure/);
  assert.equal(rows(db, "orders")[0].provider_id, session.id);
  db.batch = write;
  const recovered = await recoverLegacyStripeOrder(db, env, session);
  assert.equal(recovered.state, "paid");
  const snapshot = JSON.parse(recovered.snapshot);
  assert.equal(snapshot.shippingId, "au-express");
  assert.deepEqual(snapshot.shipping, { label: "Express tracked shipping", amount: 13.95, requiresAddress: true });
  assert.equal(snapshot.notes, "Leave in the mailbox");
  assert.deepEqual(rows(db, "notifications").map(({ recipient, status }) => [recipient, status]), [
    ["merchant", "sent"], ["customer", "pending"],
  ]);
  await recoverLegacyStripeOrder(db, env, session);
  assert.equal(rows(db, "notifications").length, 2);
});

test("the signed admin identity, host, audience, expiry and form origin are independently enforced", async (t) => {
  const db = sqlite("live");
  const { env } = context(db, undefined, undefined, { live: true });
  Object.assign(env, { ORDER_ADMIN_HOST: "gloamweald.com", ACCESS_TEAM_HOST: "fixture.cloudflareaccess.com",
    ACCESS_AUDIENCE: "fixture-audience", ORDER_ADMIN_EMAIL: "owner@example.test" });
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
  const keys = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const publicKey = await crypto.subtle.exportKey("jwk", keys.publicKey);
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "https://fixture.cloudflareaccess.com/cdn-cgi/access/certs");
    return Response.json({ keys: [{ ...publicKey, kid: "fixture-key" }] });
  });
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");
  const token = async (claims = {}) => {
    const content = encode({ alg: "RS256", kid: "fixture-key" }) + "." + encode({
      iss: "https://fixture.cloudflareaccess.com", aud: ["fixture-audience"], exp: Date.now() / 1000 + 60,
      sub: "fixture-owner", email: "owner@example.test", ...claims,
    });
    const signature = await crypto.subtle.sign(algorithm.name, keys.privateKey, new TextEncoder().encode(content));
    return content + "." + Buffer.from(signature).toString("base64url");
  };
  const access = (jwt, options = {}, host = "gloamweald.com", search = "") => admin({
    request: new Request("https://" + host + "/orders-admin" + search, { ...options, headers: {
      "Cf-Access-Jwt-Assertion": jwt, ...options.headers,
    } }), env,
  });
  const valid = await token();
  assert.equal((await access(valid)).status, 200);
  assert.equal((await access(valid, {}, "preview.example.test")).status, 403);
  assert.equal((await access(await token({ aud: ["wrong"] }))).status, 403);
  assert.equal((await access(await token({ exp: Date.now() / 1000 - 60 }))).status, 403);
  assert.equal((await access(await token({ email: "someone-else@example.test" }))).status, 403);
  assert.equal((await access(valid, { method: "POST", headers: { Origin: "https://external.example.test" },
    body: new URLSearchParams({ action: "review-event" }) })).status, 403);
  assert.equal((await access(valid, { method: "POST", headers: { Origin: "null" },
    body: new URLSearchParams({ action: "review-event" }) })).status, 403);
  db.sql.prepare("INSERT INTO provider_events (provider, event_id, event_type, provider_id, issue, received) VALUES (?, ?, ?, ?, ?, ?)")
    .run("stripe", "evt_fixture", "fixture.event", "fixture", "Needs review", Date.now());
  const updated = await access(valid, { method: "POST", headers: { Origin: "https://gloamweald.com" },
    body: new URLSearchParams({ action: "review-event", provider: "stripe", "event-id": "evt_fixture" }) });
  assert.equal(updated.status, 303);
  assert.equal(rows(db, "provider_events")[0].reviewed, 1);
  const submitDiscount = (fields) => access(valid, { method: "POST", headers: { Origin: "https://gloamweald.com" },
    body: new URLSearchParams(fields) });
  const create = { action: "save-discount", code: "fixture20", percent: "20", expiry: "2099-12-05" };
  assert.equal((await submitDiscount({ ...create, percent: "100" })).status, 400);
  assert.equal((await submitDiscount({ ...create, expiry: "2099-02-30" })).status, 400);
  assert.equal((await submitDiscount(create)).status, 303);
  assert.equal((await submitDiscount(create)).status, 409);
  assert.equal(rows(db, "discount_codes")[0].expires_at, Date.parse("2099-12-06T00:00:00+10:00"));
  assert.equal((await submitDiscount({ ...create, edit: "1", percent: "22" })).status, 303);
  assert.equal(rows(db, "discount_codes")[0].percent, 22);
  assert.equal((await submitDiscount({ action: "set-discount-status", code: create.code, active: "0" })).status, 303);
  assert.equal(rows(db, "discount_codes")[0].active, 0);
  const manager = await access(valid, {}, "gloamweald.com", "?view=discounts");
  assert.equal(manager.headers.get("Cache-Control"), "private, no-store");
  assert.equal(manager.headers.get("Referrer-Policy"), "same-origin");
  assert.match(await manager.text(), /FIXTURE20 · 22% · Inactive/);
});

function seedPaidOrder(db, provider = "stripe") {
  const snapshot = fixture();
  const orderId = provider === "stripe" ? "cs_test_financial" : "PAYPALORDER1";
  const paymentId = provider === "stripe" ? "pi_financial" : "CAPTURE1";
  db.sql.prepare(`INSERT INTO orders (reference, checkout_key, mode, provider, provider_id, payment_id, snapshot,
    state, financial_status, created, next_check, paid_at) VALUES (?, ?, 'test', ?, ?, ?, ?, 'paid', 'paid', 1, 1, 1)`)
    .run(snapshot.reference, randomUUID(), provider, orderId, paymentId, JSON.stringify(snapshot));
  for (const recipient of ["merchant", "customer"]) {
    db.sql.prepare("INSERT INTO notifications (reference, recipient, next_attempt) VALUES (?, ?, 0)").run(snapshot.reference, recipient);
  }
  return { orderId, paymentId, reference: snapshot.reference };
}

test("a missed Stripe refund is recovered across pages, and overlapping workers do not move the cursor twice", async (t) => {
  const db = sqlite();
  const { paymentId } = seedPaidOrder(db);
  const now = Date.now();
  const refund = (id, amount, fullyRefunded, created) => ({ id, type: "charge.refunded", livemode: false, created,
    data: { object: { payment_intent: paymentId, amount: 6095, amount_refunded: amount, refunded: fullyRefunded } } });
  const created = Math.floor(now / 1000) - 10;
  let unblock;
  const gate = new Promise((resolve) => { unblock = resolve; });
  let signal;
  const fetching = new Promise((resolve) => { signal = resolve; });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    assert.equal(new URL(url).pathname, "/v1/events");
    assert.ok(params.getAll("types[]").includes("charge.dispute.closed"));
    calls.push(params.get("starting_after"));
    if (calls.length === 1) {
      signal();
      await gate;
      return Response.json({ data: [refund("evt_partial_2", 1550, false, created)], has_more: true });
    }
    assert.equal(params.get("created[lt]"), String(Math.ceil(now / 1000)));
    return Response.json({ data: [refund("evt_partial_1", 550, false, created - 60)], has_more: false });
  });
  const { env } = context(db);
  const first = sweepProviderActivity(db, env, "stripe-adjustments", now);
  await fetching;
  await sweepProviderActivity(db, env, "stripe-adjustments", now);
  unblock();
  await first;
  assert.equal(rows(db, "orders")[0].state, "review");
  await sweepProviderActivity(db, env, "stripe-adjustments", now + 1);
  assert.deepEqual(calls, [null, "evt_partial_2"]);
  assert.equal(rows(db, "orders")[0].refunded_minor, 1550);
  const full = refund("evt_full", 6095, true, created + 1);
  assert.equal((await stripeEvent(db, full.data.object, full)).status, 200);
  assert.equal((await stripeEvent(db, full.data.object, full)).status, 200);
  assert.equal(rows(db, "orders")[0].state, "refunded");
  assert.equal(rows(db, "orders")[0].refunded_minor, 6095);
  assert.equal(rows(db, "orders")[0].issue, null, "a final outcome on an unfulfilled order does not need an unresolved alert");
  assert.equal(rows(db, "payment_adjustments").length, 3);
});

test("a PayPal sweep recovers reversals and persists ambiguous refunds as holds", async (t) => {
  const db = sqlite();
  const { paymentId, orderId } = seedPaidOrder(db, "paypal");
  const event = (type, id) => ({ id, event_type: type, create_time: new Date().toISOString(), resource: {
    id, supplementary_data: { related_ids: { capture_id: paymentId, order_id: orderId } },
  } });
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/v1/oauth2/token")) return Response.json({ access_token: "fixture" });
    if (url.includes("/webhooks-events?")) {
      const query = new URL(url).searchParams;
      assert.equal(query.get("start_time"), "2026-01-01T00:00:01Z");
      assert.equal(query.get("end_time"), "2026-01-01T00:45:00Z");
      return Response.json({ events: [
        event("PAYMENT.CAPTURE.REFUNDED", "WH-REFUND"), event("PAYMENT.CAPTURE.REVERSED", "WH-REVERSAL"),
      ] });
    }
    if (url.endsWith("/v2/payments/captures/" + paymentId)) return Response.json({ id: paymentId, status: "PARTIALLY_REFUNDED" });
    assert.fail("Unexpected provider request");
  });
  const env = { ...context(db).env, ORDER_RECONCILE_FROM: "2026-01-01T00:00:00.500Z" };
  await sweepProviderActivity(db, env, "paypal", Date.parse("2026-01-01T00:45:00.250Z"));
  assert.equal(rows(db, "orders")[0].financial_status, "reversed");
  assert.deepEqual(rows(db, "payment_adjustments").map(({ status }) => status), ["partially-refunded", "reversed"]);
  assert.deepEqual(rows(db, "notifications").map(({ status }) => status), ["held", "held"]);
});

test("verified disputes resolve per case while stale events cannot resurrect an older hold", async () => {
  const db = sqlite();
  const { paymentId } = seedPaidOrder(db);
  const timestamp = Math.floor(Date.now() / 1000);
  async function dispute(id, caseId, status, delta) {
    const raw = JSON.stringify({ id, type: status === "needs_response" ? "charge.dispute.created" : "charge.dispute.closed",
      livemode: false, created: timestamp + delta, data: { object: { id: caseId, payment_intent: paymentId, status } } });
    const signature = createHmac("sha256", "whsec_fixture").update(timestamp + "." + raw).digest("hex");
    assert.equal((await stripeWebhook(context(db, raw, { "stripe-signature": `t=${timestamp},v1=${signature}` }))).status, 200);
  }
  await dispute("won", "dp_one", "won", 0);
  await dispute("old-open", "dp_one", "needs_response", -100);
  assert.equal(rows(db, "orders")[0].financial_status, "dispute-won");
  assert.equal(rows(db, "orders")[0].state, "paid");
  await dispute("new-open", "dp_two", "needs_response", 1);
  assert.equal(rows(db, "orders")[0].state, "review");
  await dispute("lost", "dp_two", "lost", 2);
  assert.equal(rows(db, "orders")[0].financial_status, "dispute-lost");
  assert.equal(rows(db, "orders")[0].state, "refunded");
});

test("a dispute during an external send preserves the hold and message history; uncertain delivery needs review", async () => {
  const db = sqlite();
  const { paymentId, reference } = seedPaidOrder(db);
  const { recordPaymentAdjustment } = await import("../src/orders.js");
  const { applyDeliveryEvents } = await import("../src/order-notifications.js");
  const adjust = (id, outcome, occurred) => recordPaymentAdjustment(db, "stripe", { id, type: "charge.dispute.updated" },
    { paymentId, disputeId: "dp_delivery", disputeOutcome: outcome, status: outcome === "open" ? "disputed" : "dispute-resolved", occurred });
  let calls = 0;
  await deliverDueNotifications(db, context(db).env, async () => {
    calls++;
    await adjust("open-during-send", "open", 1);
    return { id: "mail_fixture" };
  });
  assert.equal(calls, 1);
  const sent = rows(db, "notifications")[0];
  assert.equal(sent.status, "held");
  assert.equal(sent.message_id, "mail_fixture");
  db.sql.prepare("INSERT INTO email_events VALUES ('email_fixture', 'mail_fixture', 'delivered', 2)").run();
  await applyDeliveryEvents(db, "mail_fixture");
  assert.equal(rows(db, "notifications")[0].status, "held");
  assert.equal(await resendNotification(db, reference, "merchant", "fixture-owner"), false);
  assert.equal(rows(db, "order_activity").length, 0);
  await adjust("won", "won", 3);
  assert.equal(rows(db, "notifications")[0].status, "delivered");
  await deliverDueNotifications(db, context(db).env, async () => {
    await adjust("reopened", "open", 4);
    throw new Error("Submission response lost");
  });
  assert.equal(rows(db, "notifications")[1].status, "held");
  assert.equal(rows(db, "notifications")[1].held_from, "review");
  await adjust("won-again", "won", 5);
  assert.equal(rows(db, "notifications")[1].status, "review");
});

test("manual payment verification requires financial facts and can resolve a historical dispute without clearing its record", async (t) => {
  const db = sqlite();
  const { reference, orderId, paymentId } = seedPaidOrder(db);
  const { recheckOrder } = await import("../src/order-providers.js");
  const { recordPaymentAdjustment } = await import("../src/orders.js");
  await recordPaymentAdjustment(db, "stripe", { id: "old-unkeyed-dispute", type: "charge.dispute.created" },
    { paymentId, status: "disputed", occurred: Date.now() - 60_000 });
  const current = () => rows(db, "orders")[0];
  assert.equal(current().state, "review");
  let providerDown = true;
  let otherDisputeOpen = false;
  t.mock.method(globalThis, "fetch", async (value) => {
    const url = new URL(value);
    if (url.pathname.endsWith(orderId)) return Response.json({
      id: orderId, client_reference_id: reference, livemode: false, status: "complete",
      payment_status: "paid", payment_intent: paymentId, amount_total: 6095, currency: "aud",
    });
    if (url.pathname.endsWith(paymentId)) return providerDown ? Response.json({}, { status: 503 }) :
      Response.json({ id: paymentId, livemode: false, latest_charge: { amount_refunded: 0 } });
    if (url.pathname === "/v1/disputes") {
      assert.equal(url.searchParams.get("payment_intent"), paymentId);
      const data = [{ id: "dp_resolved", status: "won", payment_intent: paymentId }];
      if (otherDisputeOpen) data.push({ id: "dp_other", status: "under_review", payment_intent: paymentId });
      return Response.json({ data, has_more: false });
    }
    assert.fail("Unexpected provider request");
  });
  // A previously unrecorded payment must not enter the fulfilment queue on a failed recheck.
  db.sql.exec("UPDATE orders SET payment_id = NULL, state = 'pending', financial_status = NULL, issue = NULL; DELETE FROM notifications;");
  await assert.rejects(recheckOrder(db, context(db).env, current()));
  assert.equal(current().state, "pending");
  assert.equal(rows(db, "notifications").length, 0);
  db.sql.prepare("UPDATE orders SET payment_id = ?, state = 'review', financial_status = 'dispute-review'").run(paymentId);
  providerDown = false;
  const verified = await recheckOrder(db, context(db).env, current());
  assert.equal(verified.financial_status, "dispute-won");
  assert.equal(verified.state, "paid");
  assert.ok(rows(db, "payment_adjustments").some(({ event_id }) => event_id === "old-unkeyed-dispute"));
  db.sql.exec("DELETE FROM payment_adjustments WHERE dispute_id = 'dp_resolved'");
  await recordPaymentAdjustment(db, "stripe", { id: "new-open-recheck", type: "charge.dispute.created" },
    { paymentId, disputeId: "dp_resolved", disputeOutcome: "open", status: "disputed", occurred: Date.now() - 1000 });
  otherDisputeOpen = true;
  const runBatch = db.batch.bind(db);
  t.mock.method(db, "batch", async (operations) => {
    const result = await runBatch(operations);
    assert.notEqual(current().state, "paid", "an incomplete set of observations must never be visible");
    return result;
  });
  assert.equal((await recheckOrder(db, context(db).env, current())).state, "review");

});

test("ordinary PayPal reconciliation never queues a refunded capture for fulfilment, even without the refund event", async (t) => {
  const db = sqlite();
  const { orderId, reference, paymentId } = seedPaidOrder(db, "paypal");
  db.sql.exec("UPDATE orders SET payment_id = NULL, state = 'pending', capture_requested = 1, financial_status = NULL; DELETE FROM notifications;");
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/v1/oauth2/token")) return Response.json({ access_token: "fixture" });
    assert.match(url, new RegExp("/v2/checkout/orders/" + orderId));
    return Response.json({ id: orderId, status: "COMPLETED", purchase_units: [{
      reference_id: reference, payments: { captures: [{ id: paymentId, status: "REFUNDED", amount: { value: "60.95", currency_code: "AUD" } }] },
    }] });
  });
  await reconcileDueOrders(db, context(db).env, "paypal");
  assert.equal(rows(db, "orders")[0].state, "refunded");
  assert.equal(rows(db, "orders")[0].refunded_minor, 6095);
  assert.equal(rows(db, "notifications").length, 0);
});

test("a failed record remains visible without stalling later paid sessions in the same sweep", async (t) => {
  const db = sqlite();
  const now = Date.now();
  const first = fixture();
  const second = fixture();
  const insert = db.sql.prepare(`INSERT INTO orders (reference, checkout_key, mode, provider, provider_id, snapshot, created, next_check)
    VALUES (?, ?, 'test', 'stripe', ?, ?, ?, 0)`);
  const sessions = [first, second].map((snapshot, i) => {
    snapshot.reference = "GLOAM-FIXTURE-" + i;
    const id = "cs_test_recovered" + i;
    insert.run(snapshot.reference, randomUUID(), id, JSON.stringify(snapshot), now - 1);
    return { id, client_reference_id: snapshot.reference, livemode: false, status: "complete", payment_status: "paid",
      amount_total: i ? 6095 : 9999, payment_intent: "pi_recovered" + i, currency: "aud" };
  });
  t.mock.method(globalThis, "fetch", async (value) => {
    const url = new URL(value);
    if (url.pathname === "/v1/checkout/sessions") return Response.json({ data: sessions, has_more: false });
    return Response.json(sessions.find(({ id }) => url.pathname.endsWith(id)));
  });
  await sweepProviderActivity(db, context(db).env, "stripe");
  assert.deepEqual(rows(db, "orders").map(({ state }) => state), ["review", "paid"]);
  assert.match(rows(db, "provider_events")[0].issue, /Recheck/);
  assert.equal(rows(db, "notifications").length, 2);
});

test("the Worker heartbeat reports unresolved records independently of email", async (t) => {
  const db = sqlite();
  const { scheduled } = (await import("../workers/orders-worker.js")).default;
  db.sql.prepare("INSERT INTO provider_events (provider, event_id, event_type, provider_id, issue, received) VALUES (?, ?, ?, ?, ?, ?)")
    .run("stripe", "evt_unmatched", "charge.dispute.created", "pi_unknown", "Awaiting matching order", Date.now());
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push([url, options.body]);
    return new Response(null, { status: 204 });
  });
  const env = { ORDER_MODE: "test", ORDER_DB: db, ORDER_HEARTBEAT_URL: "https://heartbeat.example.test/synthetic" };
  await scheduled(null, env);
  db.sql.exec("UPDATE provider_events SET issue = NULL");
  await scheduled(null, env);
  assert.deepEqual(requests, [
    ["https://heartbeat.example.test/synthetic/fail", "1 order or notification issues. Failed jobs: none."],
    ["https://heartbeat.example.test/synthetic", ""],
  ]);
});
