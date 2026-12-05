import { CURRENCY, percentageDiscountCents, toCents } from "./money.js";
import { checkoutConfiguredLineItem } from "./product-catalog.js";
import { CHECKOUT_SHIPPING_METHODS, checkoutShippingAmount } from "./shipping.js";


export function moneyValue(amount) {
  return Number(amount || 0).toFixed(2);
}

function safeText(value, maxLength = 400) {
  if (value == null) return "";
  if (typeof value !== "string") throw new Error("Delivery details must be entered as text.");
  if (value.length > maxLength) throw new Error(`A checkout field exceeds ${maxLength} characters.`);
  return value.trim();
}

export function checkoutShippingForOrder(shippingId, subtotal, country = "AU") {
  if (!Object.hasOwn(CHECKOUT_SHIPPING_METHODS, shippingId)) {
    throw new Error("Choose a valid shipping method.");
  }
  const method = CHECKOUT_SHIPPING_METHODS[shippingId];

  if (!method.countries.includes(country)) throw new Error("Choose shipping available for your destination.");
  const amount = checkoutShippingAmount(shippingId, subtotal);
  if (amount === null || method.quoteRequired) {
    throw new Error("International shipping needs a custom quote before payment.");
  }

  return {
    label: method.label,
    amount,
    requiresAddress: Boolean(method.requiresAddress),
  };
}

function normaliseItems(input, preview) {
  const rawItems = Array.isArray(input.items) ? input.items : [];
  const lines = new Map();
  const options = { allowPlaceholderPrice: preview };
  if (rawItems.length > 40) throw new Error("Place orders with more than 40 different configurations separately.");

  rawItems.forEach((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid cart item.");
    if (item.quantity !== undefined && (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10)) {
      throw new Error("Choose a quantity between 1 and 10.");
    }
    if (item.selections !== undefined && (!item.selections || typeof item.selections !== "object" || Array.isArray(item.selections))) {
      throw new Error("Invalid product options.");
    }
    const line = checkoutConfiguredLineItem({
      productId: safeText(item.productId || item.id, 80),
      quantity: item.quantity ?? 1,
      selections: item.selections || {},
    }, options);
    const existing = lines.get(line.cartKey);
    if (existing) {
      existing.quantity = Math.min(10, existing.quantity + line.quantity);
    } else {
      lines.set(line.cartKey, line);
    }
  });

  const items = [...lines.values()].map((line) => ({
    ...line,
    lineTotal: (toCents(line.unitAmount) * line.quantity) / 100,
  }));

  if (!items.length) throw new Error("Cart is empty.");
  return items;
}

function normaliseCustomer(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid customer details.");
  const customer = {
    name: safeText(input.name, 180),
    email: safeText(input.email, 180),
    phone: safeText(input.phone, 80),
    address1: safeText(input.address1, 180),
    address2: safeText(input.address2, 180),
    city: safeText(input.city, 120),
    state: safeText(input.state, 120),
    postcode: safeText(input.postcode, 40),
    country: safeText(input.country || "AU", 10),
  };

  if (!customer.name) throw new Error("Name is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw new Error("A valid email is required.");
  return customer;
}

function assertAustralianAddress(customer, shipping) {
  if (!shipping.requiresAddress) return;

  if (customer.country !== "AU") {
    throw new Error("International shipping needs a custom quote before payment.");
  }

  ["address1", "city", "state", "postcode"].forEach((field) => {
    if (!customer[field]) throw new Error("Postal address is required for Australian shipping.");
  });
}

function orderReference() {
  const random = new Uint8Array(3);
  crypto.getRandomValues(random);
  const suffix = [...random].map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `GLOAM-${Date.now().toString(36).toUpperCase()}-${suffix}`;
}

export function normaliseOrder(input, { preview = false, discount } = {}) {
  const items = normaliseItems(input, preview);
  const customer = normaliseCustomer(input.customer);
  const subtotalCents = items.reduce((total, item) => total + toCents(item.lineTotal), 0);
  const subtotal = subtotalCents / 100;
  const shippingId = safeText(input.shippingId || "au-standard", 80);

  if (shippingId === "pickup") {
    throw new Error("Local pickup is not available as a standard checkout option. Choose Australia Post shipping.");
  }

  const shipping = checkoutShippingForOrder(shippingId, subtotal, customer.country);
  assertAustralianAddress(customer, shipping);

  const discountCents = discount ? percentageDiscountCents(subtotalCents, discount.percent) : 0;
  const total = (subtotalCents - discountCents + toCents(shipping.amount)) / 100;
  if (discount && total < 0.50) throw new Error("This discount leaves the order below the minimum payable amount of $0.50 AUD.");

  return {
    reference: orderReference(),
    customer,
    items,
    shippingId,
    shipping,
    notes: safeText(input.notes, 1200),
    subtotal,
    ...(discount && { discount: { ...discount, amount: discountCents / 100 } }),
    total,
    currency: CURRENCY,
    createdAt: new Date().toISOString(),
  };
}
