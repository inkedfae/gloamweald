import data from "./catalogue-data.generated.js";

const { freeStandardThreshold: FREE_STANDARD_THRESHOLD, expressUpgrade, methods } = data.shipping;
export const CHECKOUT_SHIPPING_METHODS = Object.freeze(Object.fromEntries(
  Object.entries(methods).map(([id, method]) => [id, {
    ...method,
    ...(["au-standard", "au-express"].includes(id) ? { freeAtSubtotal: FREE_STANDARD_THRESHOLD } : {}),
    ...(id === "au-express" ? { upgradeAmountAtFreeStandard: expressUpgrade } : {}),
  }]),
));

export function shippingInformationHtml(escape) {
  const amounts = Object.values(methods).filter((method) => method.displayLabel && Number.isFinite(method.baseAmount))
    .map((method) => `<p>${escape(method.displayLabel)} &mdash; $${method.baseAmount.toFixed(2)}</p>`);
  const format = (amount) => Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  amounts.push(`<p>Standard tracked shipping is free on Australian orders of $${format(FREE_STANDARD_THRESHOLD)} or more. An express upgrade is available for an additional $${format(expressUpgrade)}.</p>`);
  return amounts.join("\n          ");
}

export function checkoutShippingAmount(shippingId, subtotal) {
  if (!Object.hasOwn(CHECKOUT_SHIPPING_METHODS, shippingId)) return null;
  const method = CHECKOUT_SHIPPING_METHODS[shippingId];
  if (method.quoteRequired || method.baseAmount === null) return null;

  if (shippingId === "au-standard" && subtotal >= FREE_STANDARD_THRESHOLD) return 0;
  if (shippingId === "au-express" && subtotal >= FREE_STANDARD_THRESHOLD) {
    return method.upgradeAmountAtFreeStandard;
  }

  return method.baseAmount;
}

export function shippingOptionsForCountry(country) {
  const region = country === "AU" ? "AU" : "INTL";
  return Object.keys(CHECKOUT_SHIPPING_METHODS)
    .filter((id) => CHECKOUT_SHIPPING_METHODS[id].countries.includes(region));
}

export function checkoutShippingDescription(id) {
  const method = CHECKOUT_SHIPPING_METHODS[id];
  if (id === "au-standard") {
    return `Standard tracked shipping is free on Australian orders of $${method.freeAtSubtotal} or more.`;
  }
  if (id === "au-express") {
    return `Express tracked shipping is $${method.baseAmount.toFixed(2)}, or a $${method.upgradeAmountAtFreeStandard} upgrade on Australian orders of $${method.freeAtSubtotal} or more.`;
  }
  if (id === "international-quote" || method?.quoteRequired) {
    return "International shipping needs a custom quote before payment. Contact Gloamweald before ordering.";
  }
  return method ? `${method.label} is $${method.baseAmount.toFixed(2)}.` : "Choose a shipping method.";

}
