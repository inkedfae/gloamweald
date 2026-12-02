import * as catalog from "./product-catalog.js";
import { allowPlaceholderPrice } from "./storefront-links.js";

const { productById } = catalog;
const CART_STORAGE_KEY = allowPlaceholderPrice ? "gloamweald-preview-cart" : "gloamweald-cart";
const CART_NOTICE_KEY = CART_STORAGE_KEY + "-unavailable";
const PRICE_NOTICE_KEY = CART_STORAGE_KEY + "-price-changes";
const CHECKOUT_CART_KEY = CART_STORAGE_KEY + "-checkout";
const temporaryStorage = new Map();

function readStoredList(key) {
  try {
    const value = temporaryStorage.has(key) ? temporaryStorage.get(key) : localStorage.getItem(key);
    const list = JSON.parse(value || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function storeList(key, list) {
  const value = JSON.stringify(list);
  try {
    localStorage.setItem(key, value);
    temporaryStorage.delete(key);
  } catch {
    temporaryStorage.set(key, value);
  }
}

export function cartNotices() {
  return readStoredList(CART_NOTICE_KEY);
}

export function cartPriceChanges() {
  return readStoredList(PRICE_NOTICE_KEY);
}

export function dismissCartNotices() {
  storeList(CART_NOTICE_KEY, []);
}

export function dismissCartPriceChanges() {
  storeList(PRICE_NOTICE_KEY, []);
}

export function readCart() {
  const saved = readStoredList(CART_STORAGE_KEY);
  const lines = [];
  const unavailable = new Set(cartNotices());
  const priceChanges = new Map(cartPriceChanges().filter((change) => change?.key).map((change) => [change.key, change]));
  let changed = false;
  for (const item of saved) {
    const id = item?.productId || item?.id;
    try {
      const line = catalog.configuredCartLine({ productId: id, quantity: item.quantity, selections: item.selections || {} },
        { allowPlaceholderPrice });
      if (typeof item.key === "string" && item.key.startsWith(`${id}|length:`) && item.key !== line.key) {
        throw new Error("The saved configuration has changed.");
      }
      const previous = item.finalUnitPrice ?? item.price;
      if (Number.isFinite(previous) && Math.round(previous * 100) !== Math.round(line.finalUnitPrice * 100)) {
        const original = priceChanges.get(line.key)?.previous ?? previous;
        if (original === line.finalUnitPrice) priceChanges.delete(line.key);
        else priceChanges.set(line.key, { key: line.key, name: line.productName, previous: original, current: line.finalUnitPrice });
        changed = true;
      }
      lines.push(line);
    } catch {
      unavailable.add(item?.productName || catalog.productById(id)?.name || catalog.archivedProductById(id)?.name || id || "An item");
      changed = true;
    }
  }
  if (changed) {
    storeList(CART_NOTICE_KEY, [...unavailable]);
    storeList(PRICE_NOTICE_KEY, [...priceChanges.values()]);
    saveCart(lines);
  }
  return lines;
}

export function updateCartCount() {
  const count = readCart().reduce((total, item) => total + item.quantity, 0);
  document.querySelectorAll("[data-cart-count]").forEach((badge) => {
    badge.textContent = String(count);
    badge.hidden = count === 0;
    badge.setAttribute("aria-label", `${count} item${count === 1 ? "" : "s"} in cart`);
  });
}

function refreshCartUi() {
  updateCartCount();
  window.dispatchEvent(new Event("gloamweald-cart-changed"));
}

function saveCart(cart) {
  const stored = cart.map((item) => ({
    key: item.key || item.id,
    id: item.productId || item.id,
    productId: item.productId || item.id,
    productName: item.productName,
    quantity: Math.max(1, Number(item.quantity) || 1),
    basePrice: item.basePrice,
    finalUnitPrice: item.finalUnitPrice ?? item.price,
    selections: item.selections || {},
    lineSummary: item.lineSummary || "",
  }));
  storeList(CART_STORAGE_KEY, stored);
}

function writeCart(cart) {
  saveCart(cart);
  const keys = new Set(cart.map((item) => item.key));
  const changes = cartPriceChanges();
  const remaining = changes.filter((change) => keys.has(change?.key));
  if (remaining.length !== changes.length) storeList(PRICE_NOTICE_KEY, remaining);
  refreshCartUi();
}

export function rememberPurchasedCart(reference, items) {
  if (!reference) return;
  storeList(CHECKOUT_CART_KEY, [{ reference, lines: items.map(({ key, quantity }) => ({ key, quantity })) }]);
}

export function clearPurchasedCart(reference) {
  const [attempt] = readStoredList(CHECKOUT_CART_KEY);
  const current = readCart();
  if (attempt?.reference !== reference || !Array.isArray(attempt?.lines)) return { empty: current.length === 0, matched: false };
  storeList(CHECKOUT_CART_KEY, []);
  const paid = new Map(attempt.lines.map(({ key, quantity }) => [key, quantity]));
  const remaining = current.map((line) => ({ ...line, quantity: line.quantity - (paid.get(line.key) || 0) }))
    .filter((line) => line.quantity > 0);
  if (!remaining.length) dismissCartPriceChanges();
  writeCart(remaining);
  return { empty: remaining.length === 0, matched: true };
}

export function cartLineItems() {
  return readCart()
    .map((item) => ({
      ...item,
      product: item.product || productById(item.productId || item.id),
      price: item.finalUnitPrice || item.price,
      lineTotal: Math.round((item.finalUnitPrice || item.price) * item.quantity * 100) / 100,
    }))
    .filter((item) => item.product && item.price !== null);
}

export function cartSubtotal() {
  return cartLineItems().reduce((total, item) => total + item.lineTotal, 0);
}

export function addConfiguredToCart(line, replaceKey = "") {
  const cart = readCart().filter((item) => !replaceKey || (item.key || item.id) !== replaceKey);
  const existing = cart.find((item) => (item.key || item.id) === (line.key || line.id));
  if (existing) {
    existing.quantity = Math.min(10, existing.quantity + line.quantity);
  } else {
    cart.push(line);
  }

  writeCart(cart);
  announceCart(`${line.productName} ${replaceKey ? "updated in" : "added to"} cart.`);
}

export function updateCartItem(cartKey, quantity) {
  const cart = readCart()
    .map((item) =>
      (item.key || item.id) === cartKey
        ? { ...item, quantity: Math.max(0, quantity) }
        : item,
    )
    .filter((item) => item.quantity > 0);
  writeCart(cart);
}

export function removeCartItem(cartKey) {
  writeCart(readCart().filter((item) => (item.key || item.id) !== cartKey));
}

function announceCart(message) {
  let announcer = document.querySelector("[data-cart-announcer]");
  if (!announcer) {
    announcer = document.createElement("p");
    announcer.className = "visually-hidden";
    announcer.dataset.cartAnnouncer = "";
    announcer.setAttribute("aria-live", "polite");
    document.body.append(announcer);
  }
  announcer.textContent = message;
}
