import { retrieveStripeCheckoutLineItems } from "./checkout-shared.js";
import { bindProviderOrder, orderByProvider, orderByReference, query, reserveOrder, recordPayment } from "./orders.js";

const join = (meta, prefix) => [1, 2, 3, 4].map((part) => meta[`${prefix}_${part}`] || "").join("");

export function isLegacyStripeSession(session) {
  return Boolean(session?.metadata?.customer_email && session.metadata.reference && session.metadata.shipping_id);
}

export async function recoverLegacyStripeOrder(db, env, session) {
  const existing = await orderByProvider(db, "stripe", session.id);
  if (existing) return existing;
  if (!isLegacyStripeSession(session) || session.payment_status !== "paid" || session.status !== "complete" ||
      session.livemode !== (env.ORDER_MODE === "live")) return null;
  const meta = session.metadata;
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
  await bindProviderOrder(db, row, session.id);
  const result = await recordPayment(db, row, {
    paymentId: session.payment_intent, amount: session.amount_total, currency: session.currency.toUpperCase(),
  });
  const markers = [
    ["merchant", "gloamweald_order_email_sent"],
    ["customer", "gloamweald_customer_email_sent"],
  ];
  for (const [recipient, field] of markers) {
    if (meta[field] === "true") {
      await query(db, "UPDATE notifications SET status = 'sent' WHERE reference = ? AND recipient = ? AND attempts = 0",
        row.reference, recipient).run();
    }
  }
  return result;
}
