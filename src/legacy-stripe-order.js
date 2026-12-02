import { retrieveStripeCheckoutLineItems } from "./checkout-shared.js";
import { bindProviderOrder, orderByProvider, orderByReference, reserveOrder, recordPayment } from "./orders.js";

const join = (meta, prefix) => [1, 2, 3, 4].map((part) => meta[`${prefix}_${part}`] || "").join("");

export function isLegacyStripeSession(session) {
  return Boolean(session?.metadata?.customer_email && session.metadata.reference && session.metadata.shipping_id);
}

function recordLegacyPayment(db, row, session) {
  const markers = { merchant: "gloamweald_order_email_sent", customer: "gloamweald_customer_email_sent" };
  return recordPayment(db, row, {
    paymentId: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id,
    amount: session.amount_total, currency: session.currency?.toUpperCase(),
    notifiedRecipients: Object.keys(markers).filter((recipient) => session.metadata[markers[recipient]] === "true"),
  });
}

export async function recoverLegacyStripeOrder(db, env, session) {
  if (!isLegacyStripeSession(session) || session.payment_status !== "paid" || session.status !== "complete" ||
      session.livemode !== (env.ORDER_MODE === "live")) return null;
  const meta = session.metadata;
  const existing = await orderByProvider(db, "stripe", session.id);
  if (existing && existing.reference === meta.reference && existing.mode === env.ORDER_MODE) {
    return existing.payment_id ? existing : recordLegacyPayment(db, existing, session);
  }
  const items = await retrieveStripeCheckoutLineItems(env, session.id);
  const shippingAmount = Number(meta.shipping_amount);
  const itemRows = items.filter((item, index) => !(shippingAmount > 0 && index === items.length - 1 &&
    item.description === meta.shipping_label && item.amount_total === Math.round(shippingAmount * 100)));
  if (!itemRows.length || itemRows.reduce((sum, item) => sum + item.amount_total, 0) + Math.round(shippingAmount * 100) !== session.amount_total) {
    throw new Error("Legacy Stripe line items did not match the paid total.");
  }
  const snapshot = {
    reference: meta.reference,
    createdAt: new Date(session.created * 1000).toISOString(),
    currency: session.currency.toUpperCase(),
    customer: {
      name: meta.customer_name, email: meta.customer_email, phone: meta.customer_phone,
      address1: meta.address1, address2: meta.address2, city: meta.city, state: meta.state,
      postcode: meta.postcode, country: meta.country,
    },
    shippingId: meta.shipping_id,
    shipping: { label: meta.shipping_label, amount: shippingAmount, requiresAddress: true },
    items: itemRows.map((item) => ({
      name: item.description, quantity: item.quantity, unitAmount: item.amount_total / item.quantity / 100,
      lineTotal: item.amount_total / 100,
    })),
    notes: join(meta, "notes"),
    subtotal: Number(meta.subtotal),
    total: session.amount_total / 100,
    legacy: "This checkout predates the order database. Selected options are preserved in the paid line descriptions.",
  };
  let row = await orderByReference(db, snapshot.reference);
  if (!row) {
    try {
      row = await reserveOrder(db, snapshot, "stripe", crypto.randomUUID(), env.ORDER_MODE === "test");
    } catch (error) {
      row = await orderByReference(db, snapshot.reference);
      if (!row) throw error;
    }
  }
  if (row.provider !== "stripe" || row.mode !== env.ORDER_MODE || (row.provider_id && row.provider_id !== session.id)) return null;
  await bindProviderOrder(db, row, session.id);
  return recordLegacyPayment(db, row, session);
}
