import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHmac, randomUUID } from "node:crypto";
import { createCheckout } from "../src/order-http.js";
import { onRequestPost as capture } from "../functions/api/capture-paypal-order.js";
import { onRequestPost as stripeWebhook } from "../functions/api/stripe-webhook.js";
import { onRequestPost as paypalWebhook } from "../functions/api/paypal-webhook.js";
import { onRequestPost as resendWebhook } from "../functions/api/resend-webhook.js";
import { onRequest as admin } from "../functions/orders-admin/index.js";
import { deliverDueNotifications, resendNotification } from "../src/order-notifications.js";
import { sweepProviderActivity } from "../src/order-reconciliation.js";
import { reconcileDueOrders } from "../src/order-providers.js";

const migration = ["0001_orders.sql", "0002_payment_adjustments.sql"].map((name) =>
  fs.readFileSync(new URL("../migrations/" + name, import.meta.url), "utf8")).join("\n");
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

test("legacy Stripe recovery resumes after an interrupted write without resending recorded emails", async (t) => {
  const db = sqlite();
  const session = {
    id: "cs_test_legacy", livemode: false, payment_status: "paid", status: "complete", payment_intent: "pi_legacy",
    currency: "aud", amount_total: 6095, created: Math.floor(Date.now() / 1000),
    metadata: {
      reference: "ORDER-LEGACY-1", customer_email: "buyer@example.test", shipping_id: "au-standard",
      shipping_amount: "10.95", shipping_label: "Tracked shipping", subtotal: "50",
      gloamweald_order_email_sent: "true", notes_1: "Leave ", notes_2: "in the mailbox",
    },
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.match(String(url), /\/line_items/);
    return Response.json({ data: [
      { description: "Bracelet – 19 cm · Swivel", quantity: 1, amount_total: 5000 },
      { description: "Tracked shipping", quantity: 1, amount_total: 1095 },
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
  assert.equal(JSON.parse(recovered.snapshot).notes, "Leave in the mailbox");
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
  const access = (jwt, options = {}, host = "gloamweald.com") => admin({
    request: new Request("https://" + host + "/orders-admin", { ...options, headers: {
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
  db.sql.prepare("INSERT INTO provider_events (provider, event_id, event_type, provider_id, issue, received) VALUES (?, ?, ?, ?, ?, ?)")
    .run("stripe", "evt_fixture", "fixture.event", "fixture", "Needs review", Date.now());
  const updated = await access(valid, { method: "POST", headers: { Origin: "https://gloamweald.com" },
    body: new URLSearchParams({ action: "review-event", provider: "stripe", "event-id": "evt_fixture" }) });
  assert.equal(updated.status, 303);
  assert.equal(rows(db, "provider_events")[0].reviewed, 1);
});
