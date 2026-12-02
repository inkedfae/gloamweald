import { paypalAdjustmentTypes, paypalCaptureAdjustment, paypalDisputeAdjustments, stripeAdjustment, stripeAdjustmentTypes } from "./payment-adjustments.js";
import { paypalBaseUrl, stripeApiRequest } from "./checkout-shared.js";
import { DAY, eventRecord, query } from "./orders.js";
import { acceptPaymentEvent, paypalRequest } from "./order-providers.js";
import { isLegacyStripeSession, recoverLegacyStripeOrder } from "./legacy-stripe-order.js";

const minute = 60_000;
const paypalPath = "/v1/notifications/webhooks-events";
const paymentLookback = 2 * 60 * minute;

export function paypalEventDetails(payload) {
  const event = { id: payload.id, type: payload.event_type };
  const item = payload.resource || {};
  const links = item.supplementary_data?.related_ids;
  const captureLink = item.links?.find((link) => link.rel === "up")?.href;
  const paymentId = links?.capture_id || (event.type === "PAYMENT.CAPTURE.REVERSED" && item.id) || captureLink?.match(/\/captures\/([^/?]+)$/)?.[1];
  const providerId = event.type === "CHECKOUT.ORDER.APPROVED" ? item.id : links?.order_id;
  const status = event.type === "PAYMENT.CAPTURE.REVERSED" ? "reversed"
    : event.type === "PAYMENT.CAPTURE.REFUNDED" ? "refund-review" : null;
  const adjustment = status ? { paymentId, providerOrderId: providerId, status, occurred: Date.parse(payload.create_time) } : null;
  return { event, providerId, reference: item.invoice_id || item.custom_id, adjustment };
}

async function sweepStripe(db, env, start, end, cursor) {
  const params = new URLSearchParams({ limit: "3", "created[gte]": String(Math.floor(start / 1000)), "created[lt]": String(Math.ceil(end / 1000)) });
  if (cursor) params.set("starting_after", cursor);
  const response = await stripeApiRequest(env, "checkout/sessions?" + params);
  if (!Array.isArray(response.data)) throw new Error("Stripe sessions could not be listed.");
  for (const session of response.data) {
    if (session.payment_status !== "paid" || !session.client_reference_id?.startsWith("GLOAM-") ||
        session.livemode !== (env.ORDER_MODE === "live")) continue;
    const event = { id: "reconcile-" + session.id, type: "checkout.session.reconciled" };
    await recoverListedEvent(db, "stripe", event, session.id, async () => {
      if (isLegacyStripeSession(session)) await recoverLegacyStripeOrder(db, env, session);
      await acceptPaymentEvent(db, env, "stripe", event, session.id, session.client_reference_id);
    });
  }
  return stripeNextPage(response, cursor);
}

export async function acceptPayPalEvent(db, env, payload) {
  const { event, providerId, reference, adjustment } = paypalEventDetails(payload);
  if (event.type.startsWith("CUSTOMER.DISPUTE.")) {
    const adjustments = paypalDisputeAdjustments(payload.resource || {}, Date.parse(payload.create_time));
    for (const [index, item] of adjustments.entries()) {
      const facts = index === 0 ? event : { ...event, id: event.id + "-" + index };
      await acceptPaymentEvent(db, env, "paypal", facts, undefined, item.reference, item);
    }
    return;
  }
  if (adjustment?.status === "refund-review" && adjustment.paymentId) {
    // Save a hold even if the capture endpoint is temporarily unavailable.
    let state;
    try {
      const capture = await paypalRequest(env, "/v2/payments/captures/" + encodeURIComponent(adjustment.paymentId));
      if (capture.id === adjustment.paymentId) {
        state = paypalCaptureAdjustment(capture, payload.resource.seller_payable_breakdown?.total_refunded_amount);
      }
    } catch {
      // Rechecking the payment retrieves the capture again. Missing totals never release a hold.
    }
    if (state) {
      await acceptPaymentEvent(db, env, "paypal", {
        id: [event.id, state.status, state.refundedMinor].join("-"), type: "provider.capture-status",
      }, providerId, reference, { ...adjustment, ...state });
      return;
    }
  }
  await acceptPaymentEvent(db, env, "paypal", event, providerId, reference, adjustment);
}

async function sweepStripeAdjustments(db, env, start, end, cursor) {
  const params = new URLSearchParams({ limit: "3", "created[gte]": String(Math.floor(start / 1000)),
    "created[lt]": String(Math.ceil(end / 1000)) });
  for (const type of stripeAdjustmentTypes) params.append("types[]", type);
  if (cursor) params.set("starting_after", cursor);
  const response = await stripeApiRequest(env, "events?" + params);
  if (!Array.isArray(response.data)) throw new Error("Stripe adjustments could not be listed.");
  for (const event of response.data) {
    if (event.livemode !== (env.ORDER_MODE === "live")) continue;
    const adjustment = stripeAdjustment(event);
    if (adjustment) await recoverListedEvent(db, "stripe", event, adjustment.paymentId, () =>
      acceptPaymentEvent(db, env, "stripe", event, null, adjustment.reference, adjustment));
  }
  return stripeNextPage(response, cursor);
}

function stripeNextPage(response, cursor) {
  if (!response.has_more) return null;
  const next = response.data.at(-1)?.id;
  if (!next || next === cursor) throw new Error("Stripe returned an unusable next-page cursor.");
  return next;
}

function paypalEventTime(timestamp) {
  return new Date(timestamp).toISOString().replace(/\.\d{3}Z$/, "Z");
}

async function sweepPayPal(db, env, start, end, cursor) {
  // PayPal's event-list endpoint rejects fractional seconds. Round the start up
  // so the request never searches earlier than the reconciliation cutoff.
  const params = new URLSearchParams(cursor || {
    page_size: "3",
    start_time: paypalEventTime(Math.ceil(start / 1000) * 1000),
    end_time: paypalEventTime(end),
  });
  const response = await paypalRequest(env, paypalPath + "?" + params);
  if (!Array.isArray(response.events)) throw new Error("PayPal payment events could not be listed.");
  for (const payload of response.events) {
    if (payload.event_type === "PAYMENT.CAPTURE.COMPLETED" || paypalAdjustmentTypes.includes(payload.event_type)) {
      const { event, providerId } = paypalEventDetails(payload);
      await recoverListedEvent(db, "paypal", event, providerId, () => acceptPayPalEvent(db, env, payload));
    }
  }
  const next = response.links?.find((link) => link.rel === "next");
  if (!next) return null;
  const url = new URL(next.href);
  if (url.origin !== paypalBaseUrl(env) || url.pathname !== paypalPath || !url.search || url.search === cursor) {
    throw new Error("Unexpected PayPal pagination URL.");
  }
  return url.search;
}

async function recoverListedEvent(db, provider, event, providerId, apply) {
  try {
    await apply();
  } catch {
    // Keep a failing record visible without starving other activity in the same page.
    await eventRecord(db, provider, event, providerId, "Recovery could not verify this provider event. Recheck the associated order.").run();
  }
}

const streams = {
  stripe: sweepStripe,
  "stripe-adjustments": sweepStripeAdjustments,
  "paypal-events": sweepPayPal,
};

export async function sweepProviderActivity(db, env, provider, now = Date.now()) {
  const stream = provider === "paypal" ? "paypal-events" : provider;
  const configuredStart = Date.parse(env.ORDER_RECONCILE_FROM || "");
  const initial = Number.isFinite(configuredStart) ? Math.min(configuredStart, now) : now - paymentLookback;
  const legacy = stream === "paypal-events" && await query(db,
    "SELECT completed_through FROM reconciliation_checkpoints WHERE provider = 'paypal'").first();
  // The previous PayPal stream was filtered to completed payments. Backfill its adjustment history too.
  const startAt = legacy && !Number.isFinite(configuredStart) ? Math.min(initial, legacy.completed_through) : initial;
  await query(db, `INSERT INTO reconciliation_checkpoints (provider, completed_through)
    VALUES (?, ?) ON CONFLICT(provider) DO NOTHING`, stream, startAt).run();
  const lease = now + 5 * minute;
  const checkpoint = await query(db, `UPDATE reconciliation_checkpoints SET claim_until = ?
    WHERE provider = ? AND claim_until <= ? AND (next_page IS NOT NULL OR completed_through <= ?) RETURNING *`,
  lease, stream, now, now - 30 * minute).first();
  if (!checkpoint) return;
  try {
    const floor = stream === "stripe-adjustments" ? now - 29 * DAY : -Infinity;
    let completed = checkpoint.completed_through;
    let cursor = checkpoint.next_page;
    let windowEnd = checkpoint.window_end;
    if (completed < floor) {
      await eventRecord(db, "stripe", { id: "adjustment-retention-" + completed, type: "recovery.gap" }, null,
        "The Stripe Events API no longer covers part of this recovery window. Verify affected orders in Stripe.").run();
      completed = floor;
      cursor = null;
      windowEnd = null;
    }
    const start = Math.max(Number.isFinite(configuredStart) ? configuredStart : 0, floor, completed - 15 * minute);
    const end = windowEnd ?? Math.min(now, completed + DAY);
    const nextPage = await streams[stream](db, env, start, end, cursor);
    await query(db, `UPDATE reconciliation_checkpoints SET completed_through = ?, window_end = ?, next_page = ?, claim_until = 0
      WHERE provider = ? AND claim_until = ?`, nextPage ? completed : end, nextPage ? end : null,
    nextPage || null, stream, lease).run();
  } catch (error) {
    await query(db, "UPDATE reconciliation_checkpoints SET claim_until = 0 WHERE provider = ? AND claim_until = ?", stream, lease).run();
    throw error;
  }
}
