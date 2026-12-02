import { paypalCaptureAdjustment, paypalDisputeAdjustments, stripeAdjustment } from "./payment-adjustments.js";
import {
  createStripeCheckoutSession, paypalAccessToken, paypalBaseUrl,
  paypalOrderPayload, requireEnv, retrieveStripeCheckoutSession, stripeApiRequest,
} from "./checkout-shared.js";
import {
  bindProviderOrder, cancelOrder, DAY, eventRecord, orderByProvider, orderByReference,
  paymentPending, query, recordPayment, recordPaymentAdjustment, recordPaymentAdjustments, requireCapture, OrderError,
} from "./orders.js";

export async function paypalRequest(env, path, options = {}) {
  const token = await paypalAccessToken(env);
  const response = await fetch(paypalBaseUrl(env) + path, {
    signal: AbortSignal.timeout(10_000),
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

async function reconcilePayPal(db, env, order, event, allowCapture = true, existing) {
  let data = existing || await paypalRequest(env, `/v2/checkout/orders/${encodeURIComponent(order.provider_id)}`);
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
  const capture = unit?.payments?.captures?.find((payment) => ["COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status));
  if (data.id !== order.provider_id || unit?.reference_id !== order.reference) throw new OrderError(paymentPending, 409);
  if (!capture) return order;
  const adjustment = paypalCaptureAdjustment(capture);
  if (adjustment) {
    await recordPaymentAdjustment(db, "paypal", {
      id: ["capture-status", capture.id, adjustment.status, adjustment.refundedMinor].join("-"),
      type: "provider.capture-status",
    }, { ...adjustment, paymentId: capture.id, providerOrderId: order.provider_id });
  }
  return recordPayment(db, order, {
    paymentId: capture.id,
    amount: Math.round(Number(capture.amount?.value) * 100),
    currency: capture.amount?.currency_code,
  }, event);
}

export async function reconcileOrder(db, env, order, event, { force = false, allowCapture = true } = {}) {
  if (!force && (order.state === "paid" || order.payment_id)) {
    if (event) await eventRecord(db, order.provider, event, order.provider_id).run();
    return order;
  }
  if (!order.provider_id) return order;
  if (order.provider === "paypal") return reconcilePayPal(db, env, order, event, allowCapture);

  return recordStripeSession(db, env, order, await retrieveStripeCheckoutSession(env, order.provider_id), event);
}

export async function recordStripeSession(db, env, order, session, event) {
  if (session.id !== order.provider_id || (session.client_reference_id || session.metadata?.reference) !== order.reference ||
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

// Manual verification may attach a missing provider reference only when the provider confirms our own order reference.
export async function recheckOrder(db, env, order, missingProviderId) {
  const providerId = order.provider_id || missingProviderId;
  if (!providerId || !/^[a-z0-9_]{1,200}$/i.test(providerId)) throw new OrderError("Enter a valid provider order reference.");
  let providerData;
  let paymentId;
  if (order.provider === "stripe") {
    providerData = await retrieveStripeCheckoutSession(env, providerId);
    if (providerData.id !== providerId || (providerData.client_reference_id || providerData.metadata?.reference) !== order.reference ||
        providerData.livemode !== (env.ORDER_MODE === "live")) throw new OrderError(paymentPending, 409);
    if (providerData.status === "complete" && providerData.payment_status === "paid") {
      paymentId = typeof providerData.payment_intent === "string" ? providerData.payment_intent : providerData.payment_intent?.id;
    }
  } else {
    providerData = await paypalRequest(env, "/v2/checkout/orders/" + encodeURIComponent(providerId));
    const unit = providerData.purchase_units?.[0];
    if (providerData.id !== providerId || unit?.reference_id !== order.reference ||
        (env.PAYPAL_MERCHANT_ID && unit.payee?.merchant_id !== env.PAYPAL_MERCHANT_ID)) throw new OrderError(paymentPending, 409);
    paymentId = unit.payments?.captures?.find(({ status }) => ["COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(status))?.id;
  }
  if (!paymentId) {
    if (!order.provider_id) await bindProviderOrder(db, order, providerId, providerData.url);
    if (order.provider === "stripe" && providerData.status === "expired") await cancelOrder(db, order);
    return orderByReference(db, order.reference);
  }
  if (order.payment_id && paymentId !== order.payment_id) throw new OrderError(paymentPending, 409);
  const now = Date.now();
  const observations = [];
  if (order.provider === "stripe") {
    const payment = await stripeApiRequest(env, "payment_intents/" + encodeURIComponent(paymentId) + "?expand%5B%5D=latest_charge");
    if (payment.id !== paymentId || payment.livemode !== (env.ORDER_MODE === "live")) throw new OrderError(paymentPending, 409);
    if (payment.latest_charge && typeof payment.latest_charge === "object" && payment.latest_charge.amount_refunded > 0) {
      observations.push(stripeAdjustment({ type: "charge.refunded", created: now / 1000, data: { object: payment.latest_charge } }));
    }
    const disputes = await stripeApiRequest(env, "disputes?" + new URLSearchParams({ payment_intent: paymentId, limit: "10" }));
    if (!Array.isArray(disputes.data) || disputes.has_more) throw new OrderError("Review the full dispute history in Stripe.", 409);
    for (const dispute of disputes.data) {
      if ((typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id) !== paymentId) {
        throw new OrderError(paymentPending, 409);
      }
      observations.push(stripeAdjustment({ type: "charge.dispute.closed", created: now / 1000, data: { object: dispute } }));
    }
  } else {
    const capture = await paypalRequest(env, "/v2/payments/captures/" + encodeURIComponent(paymentId));
    if (capture.id !== paymentId) throw new OrderError(paymentPending, 409);
    const refund = paypalCaptureAdjustment(capture);
    if (refund) observations.push(refund);
    const matches = await paypalRequest(env, "/v1/customer/disputes?" + new URLSearchParams({ disputed_transaction_id: paymentId, page_size: "10" }));
    if (matches.links?.some((link) => link.rel === "next") || (matches.items?.length || 0) > 10) {
      throw new OrderError("Review the full dispute history in PayPal.", 409);
    }
    for (const item of matches.items || []) {
      if (!item.dispute_id) throw new OrderError(paymentPending, 409);
      const dispute = await paypalRequest(env, "/v1/customer/disputes/" + encodeURIComponent(item.dispute_id));
      if (dispute.dispute_id !== item.dispute_id) throw new OrderError(paymentPending, 409);
      const matched = paypalDisputeAdjustments(dispute, now).find((adjustment) => adjustment.paymentId === paymentId);
      if (!matched) throw new OrderError(paymentPending, 409);
      observations.push(matched);
    }
  }

  // A bounded, complete account lookup can supersede unkeyed dispute rows written by migration 0002.
  if (observations.some((item) => item.disputeId && ["won", "lost"].includes(item.disputeOutcome))) {
    observations.push({ status: "dispute-resolved", disputeOutcome: "legacy-verified", occurred: now });
  }
  await recordPaymentAdjustments(db, order.provider, observations.map((item) => ({
    event: {
      id: ["verified", paymentId, item.disputeId, item.status, item.disputeOutcome, item.refundedMinor,
        (item.disputeId || item.disputeOutcome === "legacy-verified") ? item.occurred || now : null]
        .filter((part) => part != null).join("-"),
      type: "provider.financial-review",
    },
    adjustment: { ...item, paymentId, providerOrderId: providerId, reference: order.reference, occurred: item.occurred || now },
  })));
  if (!order.provider_id) await bindProviderOrder(db, order, providerId, providerData.url);
  const bound = { ...order, provider_id: providerId };
  if (order.provider === "stripe") return recordStripeSession(db, env, bound, providerData);
  return reconcilePayPal(db, env, bound, undefined, false, providerData);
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
  if (adjustment) {
    await recordPaymentAdjustment(db, provider, event, { ...adjustment, providerOrderId: adjustment.providerOrderId || providerId, reference });
    return;
  }
  let order = providerId && await orderByProvider(db, provider, providerId);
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
    WHERE mode = ? AND (state = 'pending' OR (state IN ('review', 'refunded') AND financial_status IS NOT NULL
      AND payment_id IS NULL AND provider_id IS NOT NULL)) AND next_check <= ?
      AND (? IS NULL OR provider = ?) ORDER BY next_check LIMIT 3`, env.ORDER_MODE, now, provider, provider).all();
  const claimUntil = now + 5 * 60_000;
  for (const candidate of results) {
    const order = await query(db, `UPDATE orders SET next_check = ?
      WHERE reference = ? AND next_check <= ? AND state = ? RETURNING *`, claimUntil, candidate.reference, now, candidate.state).first();
    if (!order) continue;
    if (!order.provider_id && now - order.created >= DAY) {
      await query(db, "UPDATE orders SET state = 'review', issue = ? WHERE reference = ? AND state = 'pending'",
        "Checkout creation was interrupted before a provider reference was saved.", order.reference).run();
      continue;
    }
    if (order.provider === "paypal" && order.state === "pending" && !order.capture_requested && now - order.created >= 3 * DAY) {
      await cancelOrder(db, order);
      continue;
    }
    const interval = order.capture_requested ? 5 * 60_000 : 30 * 60_000;
    try {
      await reconcileOrder(db, env, order, undefined, { allowCapture: order.state === "pending" });
      await query(db, "UPDATE orders SET next_check = ?, issue = CASE WHEN state = 'pending' THEN NULL ELSE issue END WHERE reference = ? AND next_check = ?",
        now + interval, order.reference, claimUntil).run();
    } catch {
      await query(db, "UPDATE orders SET next_check = ?, issue = COALESCE(issue, ?) WHERE reference = ? AND next_check = ?",
        now + interval, "Could not reconcile with payment provider. Automatic retry scheduled.", order.reference, claimUntil).run();
    }
  }
}
