import data from "./catalogue-data.js";

const { freeStandardThreshold: FREE_STANDARD_THRESHOLD, methods } = data.shipping;
export const CHECKOUT_SHIPPING_METHODS = Object.freeze(Object.fromEntries(
  Object.entries(methods).map(([id, method]) => [id, {
    ...method,
    ...(Number.isFinite(method.thresholdRate) ? { freeAtSubtotal: FREE_STANDARD_THRESHOLD, upgradeAmountAtFreeStandard: method.thresholdRate } : {}),
  }]),
));

export function shippingInformationHtml(escape) {
  const amounts = Object.values(methods).filter((method) => method.displayLabel && Number.isFinite(method.baseAmount))
    .map((method) => `<p>${escape(method.displayLabel)} &mdash; $${method.baseAmount.toFixed(2)}</p>`);
  const format = (amount) => Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  const reduced = Object.values(methods).filter((method) => Number.isFinite(method.thresholdRate));
  const free = reduced.find((method) => method.thresholdRate === 0);
  const express = reduced.find((method) => method.thresholdRate > 0);
  if (free) amounts.push(`<p>Standard tracked shipping is free on Australian orders of $${format(FREE_STANDARD_THRESHOLD)} or more.${express ? ` An express upgrade is available for an additional $${format(express.thresholdRate)}.` : ""}</p>`);
  return amounts.join("\n          ");
}

export function checkoutShippingAmount(shippingId, subtotal) {
  if (!Object.hasOwn(CHECKOUT_SHIPPING_METHODS, shippingId)) return null;
  const method = CHECKOUT_SHIPPING_METHODS[shippingId];
  if (method.quoteRequired || method.baseAmount === null) return null;

  if (Number.isFinite(method.thresholdRate) && subtotal >= FREE_STANDARD_THRESHOLD) return method.thresholdRate;

  return method.baseAmount;
}

export function shippingOptionsForCountry(country) {
  const region = country === "AU" ? "AU" : "INTL";
  return Object.keys(CHECKOUT_SHIPPING_METHODS)
    .filter((id) => CHECKOUT_SHIPPING_METHODS[id].countries.includes(region));
}

export function checkoutShippingDescription(id) {
  const method = CHECKOUT_SHIPPING_METHODS[id];
  if (method?.thresholdRate === 0) {
    return `Standard tracked shipping is free on Australian orders of $${method.freeAtSubtotal} or more.`;
  }
  if (Number.isFinite(method?.thresholdRate)) {
    return `Express tracked shipping is $${method.baseAmount.toFixed(2)}, or a $${method.upgradeAmountAtFreeStandard} upgrade on Australian orders of $${method.freeAtSubtotal} or more.`;
  }
  if (id === "international-quote" || method?.quoteRequired) {
    return "International shipping needs a custom quote before payment. Contact Gloamweald before ordering.";
  }
  return method ? `${method.label} is $${method.baseAmount.toFixed(2)}.` : "Choose a shipping method.";

}
