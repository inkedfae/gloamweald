import {
  createStripeCheckoutSession, paypalAccessToken, paypalBaseUrl,
  paypalOrderPayload, requireEnv, retrieveStripeCheckoutSession, stripeApiRequest,
} from "./checkout-shared.js";
import {
  bindProviderOrder, cancelOrder, DAY, eventRecord, orderByProvider, orderByReference,
  paymentPending, query, recordPayment, recordPaymentAdjustment, requireCapture, OrderError,
} from "./orders.js";

export async function paypalRequest(env, path, options = {}) {
  const token = await paypalAccessToken(env);
  const response = await fetch(paypalBaseUrl(env) + path, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const issue = data.details?.[0]?.issue;
    throw new OrderError(issue === "INSTRUMENT_DECLINED" ? issue : paymentPending, response.status >= 500 ? 503 : 409);
  }
  return data;
}

export async function startProviderCheckout(db, env, order, origin, test) {
  if (order.provider_id) return { id: order.provider_id, url: order.checkout_url };
  const snapshot = JSON.parse(order.snapshot);
  if (order.provider === "paypal") {
    const result = await paypalRequest(env, "/v2/checkout/orders", {
      method: "POST",
      headers: { "PayPal-Request-Id": snapshot.reference },
      body: paypalOrderPayload(snapshot),
    });
    await bindProviderOrder(db, order, result.id);
    return { id: result.id };
  }

  const session = await createStripeCheckoutSession(env, snapshot, {
    successUrl: `${origin}/success.html?provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${origin}/cart.html?checkout=stripe-cancelled`,
    durable: true,
  });
  if (session.livemode !== !test || !session.url) throw new Error("Stripe checkout session did not match this environment.");
  await bindProviderOrder(db, order, session.id, session.url);
  return { id: session.id, url: session.url };
}

export async function verifyPayPalWebhook(env, request, event) {
  const verification = await paypalRequest(env, "/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: {
      auth_algo: request.headers.get("PAYPAL-AUTH-ALGO"),
      cert_url: request.headers.get("PAYPAL-CERT-URL"),
      transmission_id: request.headers.get("PAYPAL-TRANSMISSION-ID"),
      transmission_sig: request.headers.get("PAYPAL-TRANSMISSION-SIG"),
      transmission_time: request.headers.get("PAYPAL-TRANSMISSION-TIME"),
      webhook_id: requireEnv(env, "PAYPAL_WEBHOOK_ID"),
      webhook_event: event,
    },
  });
  return verification.verification_status === "SUCCESS";
}

async function reconcilePayPal(db, env, order, event, allowCapture = true) {
  let data = await paypalRequest(env, `/v2/checkout/orders/${encodeURIComponent(order.provider_id)}`);
  const beforeCapture = data.purchase_units?.[0];
  const snapshot = JSON.parse(order.snapshot);
  if (data.id !== order.provider_id || beforeCapture?.reference_id !== order.reference ||
      (env.PAYPAL_MERCHANT_ID && beforeCapture.payee?.merchant_id !== env.PAYPAL_MERCHANT_ID)) {
    throw new OrderError(paymentPending, 409);
  }
  if (allowCapture && order.capture_requested && data.status === "APPROVED" && order.state === "pending") {
    if (beforeCapture.amount?.currency_code !== snapshot.currency ||
        Math.round(Number(beforeCapture.amount?.value) * 100) !== Math.round(snapshot.total * 100)) {
      throw new OrderError(paymentPending, 409);
    }
    try {
      data = await paypalRequest(env, `/v2/checkout/orders/${encodeURIComponent(order.provider_id)}/capture`, {
        method: "POST",
        headers: { "PayPal-Request-Id": `${order.reference}-capture`, Prefer: "return=representation" },
      });
    } catch (error) {
      if (error.message === "INSTRUMENT_DECLINED") {
        await query(db, "UPDATE orders SET capture_requested = 0 WHERE reference = ? AND state = 'pending'", order.reference).run();
      }
      throw error;
    }
  }
  const unit = data.purchase_units?.[0];
  const capture = unit?.payments?.captures?.find((payment) => payment.status === "COMPLETED");
  if (data.id !== order.provider_id || unit?.reference_id !== order.reference) throw new OrderError(paymentPending, 409);
  if (!capture) return order;
  return recordPayment(db, order, {
    paymentId: capture.id,
    amount: Math.round(Number(capture.amount?.value) * 100),
    currency: capture.amount?.currency_code,
  }, event);
}

export async function reconcileOrder(db, env, order, event, { force = false, allowCapture = true } = {}) {
  if ((!force && order.state === "paid") || (order.payment_id && order.state !== "paid")) {
    if (event) await eventRecord(db, order.provider, event, order.provider_id).run();
    return order;
  }
  if (!order.provider_id) return order;
  if (order.provider === "paypal") return reconcilePayPal(db, env, order, event, allowCapture);

  const session = await retrieveStripeCheckoutSession(env, order.provider_id);
  if (session.id !== order.provider_id || session.client_reference_id !== order.reference ||
      session.livemode !== (order.mode === "live")) throw new OrderError(paymentPending, 409);
  if (session.payment_status === "paid" && session.status === "complete") {
    return recordPayment(db, order, {
      paymentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
      amount: session.amount_total,
      currency: session.currency?.toUpperCase(),
    }, event);
  }
  if (session.status === "expired") await cancelOrder(db, order);
  return order;
}

export async function capturePayPal(db, env, order, checkoutKey) {
  if (!order || checkoutKey !== order.checkout_key) throw new OrderError("This PayPal checkout could not be verified.");
  if (order.state === "paid") return order;
  if (!await requireCapture(db, order)) throw new OrderError(paymentPending, 409);
  const updated = await reconcilePayPal(db, env, { ...order, capture_requested: 1 });
  if (updated.state !== "paid") throw new OrderError(paymentPending, 409);
  return updated;
}

export async function cancelProviderCheckout(db, env, key) {
  const stored = await query(db, "SELECT * FROM orders WHERE checkout_key = ?", key).first();
  if (!stored || stored.state === "expired") return true;
  if (stored.mode !== env.ORDER_MODE || stored.state !== "pending" || stored.capture_requested) return false;
  if (stored.provider === "stripe") {
    // An in-flight create must finish first so a second provider cannot race the original.
    if (!stored.provider_id) return false;
    try {
      await stripeApiRequest(env, `checkout/sessions/${encodeURIComponent(stored.provider_id)}/expire`, { method: "POST" });
    } catch {
      const session = await retrieveStripeCheckoutSession(env, stored.provider_id);
      if (session.status !== "expired") return false;
    }
  }
  return cancelOrder(db, stored);
}

export async function acceptPaymentEvent(db, env, provider, event, providerId, reference, adjustment = null) {
  let order = providerId && await orderByProvider(db, provider, providerId);
  if (adjustment) {
    if (!order && adjustment.paymentId) {
      order = await query(db, "SELECT * FROM orders WHERE provider = ? AND payment_id = ?", provider, adjustment.paymentId).first();
    }
    if (!order && reference) {
      const candidate = await orderByReference(db, reference);
      if (candidate?.provider === provider) order = candidate;
    }
    if (order && order.mode !== env.ORDER_MODE) throw new OrderError("Payment does not match this environment.", 409);
    await recordPaymentAdjustment(db, provider, order, event, { ...adjustment, reference });
    return;
  }
  if (!order && reference) {
    const candidate = await orderByReference(db, reference);
    if (candidate?.provider === provider && !candidate.provider_id && providerId) {
      await bindProviderOrder(db, candidate, providerId);
      order = { ...candidate, provider_id: providerId };
    }
  }
  if (!order) {
    await eventRecord(db, provider, event, providerId, "Verified event could not be matched to an order.").run();
    return;
  }
  if (order.mode !== env.ORDER_MODE) throw new OrderError("Payment does not match this environment.", 409);
  try {
    await reconcileOrder(db, env, order, event);
    await eventRecord(db, provider, event, providerId).run();
  } catch (error) {
    await eventRecord(db, provider, event, providerId, "Verification is incomplete. Review the provider record.").run();
    throw error;
  }
}

export async function reconcileDueOrders(db, env, provider = null) {
  const now = Date.now();
  const { results } = await query(db, `SELECT * FROM orders
    WHERE mode = ? AND state = 'pending' AND next_check <= ? AND (? IS NULL OR provider = ?) ORDER BY next_check LIMIT 3`, env.ORDER_MODE, now, provider, provider).all();
  for (const order of results) {
    if (!order.provider_id && now - order.created >= DAY) {
      await query(db, "UPDATE orders SET state = 'review', issue = ? WHERE reference = ? AND state = 'pending'",
        "Checkout creation was interrupted before a provider reference was saved.", order.reference).run();
      continue;
    }
    if (order.provider === "paypal" && !order.capture_requested && now - order.created >= 3 * DAY) {
      await cancelOrder(db, order);
      continue;
    }
    const interval = order.capture_requested ? 5 * 60_000 : 30 * 60_000;
    try {
      await reconcileOrder(db, env, order);
      await query(db, "UPDATE orders SET next_check = ?, issue = NULL WHERE reference = ? AND state = 'pending'",
        now + interval, order.reference).run();
    } catch {
      await query(db, "UPDATE orders SET next_check = ?, issue = ? WHERE reference = ? AND state = 'pending'",
        now + interval, "Could not reconcile with payment provider. Automatic retry scheduled.", order.reference).run();
    }
  }
}
