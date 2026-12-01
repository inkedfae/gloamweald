const FREE_STANDARD_THRESHOLD = 150;

export const CHECKOUT_SHIPPING_METHODS = Object.freeze({
  "au-standard": {
    label: "Australia Post standard tracked shipping",
    baseAmount: 10.95,
    freeAtSubtotal: FREE_STANDARD_THRESHOLD,
    requiresAddress: true,
    countries: ["AU"],
  },
  "au-express": {
    label: "Australia Post express tracked shipping",
    baseAmount: 13.95,
    freeAtSubtotal: FREE_STANDARD_THRESHOLD,
    upgradeAmountAtFreeStandard: 3,
    requiresAddress: true,
    countries: ["AU"],
  },
  "international-quote": {
    label: "International shipping quote",
    baseAmount: null,
    requiresAddress: true,
    countries: ["INTL"],
    quoteRequired: true,
  },
});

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
  return "International shipping needs a custom quote before payment. Contact Gloamweald before ordering.";
}
