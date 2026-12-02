// These normalisers receive verified webhook data or responses from the account's authenticated API.
export const stripeAdjustmentTypes = [
  "charge.refunded", "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed",
  "charge.dispute.funds_withdrawn", "charge.dispute.funds_reinstated",
];

export const paypalAdjustmentTypes = [
  "PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED",
  "CUSTOMER.DISPUTE.CREATED", "CUSTOMER.DISPUTE.UPDATED", "CUSTOMER.DISPUTE.RESOLVED",
];

export function stripeAdjustment(event) {
  const item = event.data?.object;
  if (!item || !stripeAdjustmentTypes.includes(event.type)) return null;
  const base = {
    paymentId: typeof item.payment_intent === "string" ? item.payment_intent : item.payment_intent?.id,
    reference: item.metadata?.reference,
    occurred: Number(event.created) * 1000,
  };
  if (event.type === "charge.refunded") {
    const refundedMinor = Number.isSafeInteger(item.amount_refunded) && item.amount_refunded >= 0 ? item.amount_refunded : null;
    return { ...base, refundedMinor, status: item.refunded || (refundedMinor !== null && refundedMinor >= item.amount)
      ? "refunded" : "partially-refunded" };
  }
  const outcome = item.status === "won" || item.status === "lost" ? item.status
    : ["needs_response", "under_review", "warning_needs_response", "warning_under_review"].includes(item.status) ? "open"
      : event.type === "charge.dispute.closed" || item.status ? "uncertain" : "open";
  return { ...base, disputeId: item.id, disputeOutcome: outcome, status: outcome === "open" ? "disputed" : "dispute-resolved" };
}

export function paypalCaptureAdjustment(capture, totals) {
  const status = capture.status === "REFUNDED" ? "refunded"
    : capture.status === "PARTIALLY_REFUNDED" ? "partially-refunded" : null;
  const total = capture.status === "REFUNDED" ? capture.amount : totals;
  const refundedMinor = total?.currency_code === "AUD" && /^\d+(?:\.\d{1,2})?$/.test(total.value)
    ? Math.round(Number(total.value) * 100) : null;
  return status ? { status, refundedMinor } : null;
}

export function paypalDisputeAdjustments(item, occurred) {
  const code = item.dispute_outcome?.outcome_code;
  const disputeOutcome = item.status !== "RESOLVED" ? "open"
    : code === "RESOLVED_SELLER_FAVOUR" ? "won"
      : code === "RESOLVED_BUYER_FAVOUR" ? "lost" : "uncertain";
  const transactions = item.disputed_transactions?.length ? item.disputed_transactions : [{}];
  return transactions.map((transaction) => ({
    paymentId: transaction.seller_transaction_id, reference: transaction.invoice_number,
    disputeId: item.dispute_id, disputeOutcome, occurred: Date.parse(item.update_time) || occurred,
    status: disputeOutcome === "open" ? "disputed" : "dispute-resolved",
  }));
}
