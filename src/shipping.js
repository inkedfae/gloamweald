import data from "./catalogue-data.js";

const { freeStandardThreshold, methods } = data.shipping;
const thresholdLabel = Number.isInteger(freeStandardThreshold) ? String(freeStandardThreshold) : freeStandardThreshold.toFixed(2);
const freeStandardDescription = `Standard tracked shipping is free on Australian orders of $${thresholdLabel} or more.`;

export const CHECKOUT_SHIPPING_METHODS = Object.freeze(methods);

export function shippingInformationHtml(escape) {
  const amounts = Object.values(methods).filter((method) => method.displayLabel && Number.isFinite(method.baseAmount))
    .map((method) => `<p>${escape(method.displayLabel)} &mdash; $${method.baseAmount.toFixed(2)}</p>`);
  if (methods["au-standard"].thresholdRate === 0) amounts.push(`<p>${freeStandardDescription}</p>`);
  return amounts.join("\n          ");
}

export function checkoutShippingAmount(shippingId, subtotal) {
  if (!Object.hasOwn(CHECKOUT_SHIPPING_METHODS, shippingId)) return null;
  const method = CHECKOUT_SHIPPING_METHODS[shippingId];
  if (method.quoteRequired || method.baseAmount === null) return null;

  if (method.thresholdRate === 0 && subtotal >= freeStandardThreshold) return 0;

  return method.baseAmount;
}

export function shippingOptionsForCountry(country) {
  const region = country === "AU" ? "AU" : "INTL";
  return Object.keys(CHECKOUT_SHIPPING_METHODS)
    .filter((id) => CHECKOUT_SHIPPING_METHODS[id].countries.includes(region));
}

export function checkoutShippingDescription(id) {
  if (!Object.hasOwn(CHECKOUT_SHIPPING_METHODS, id)) return "Choose a shipping method.";
  const method = CHECKOUT_SHIPPING_METHODS[id];
  if (method.thresholdRate === 0) return freeStandardDescription;
  if (method.quoteRequired) {
    return "International shipping needs a custom quote before payment. Contact Gloamweald before ordering.";
  }
  return `${method.label} is $${method.baseAmount.toFixed(2)}.`;
}
