// PayPal, Stripe, shipping and the Gloamweald catalogue use Australian dollars.
export const CURRENCY = "AUD";

export function toCents(amount) {
  return Math.round(amount * 100);
}

export function percentageDiscountCents(subtotalCents, percent) {
  return Math.round(subtotalCents * percent / 100);
}
