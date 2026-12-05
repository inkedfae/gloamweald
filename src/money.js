// PayPal, Stripe, shipping and the Gloamweald catalogue use Australian dollars.
export const CURRENCY = "AUD";

export function toCents(amount) {
  return Math.round(amount * 100);
}
