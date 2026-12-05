import * as catalog from "./product-catalog.js";
import { toCents } from "./money.js";
import { allowPlaceholderPrice } from "./storefront-links.js";

const { productById } = catalog;
const CART_STORAGE_KEY = allowPlaceholderPrice ? "gloamweald-preview-cart" : "gloamweald-cart";
const CART_NOTICE_KEY = CART_STORAGE_KEY + "-unavailable";
const PRICE_NOTICE_KEY = CART_STORAGE_KEY + "-price-changes";
const CHECKOUT_CART_KEY = CART_STORAGE_KEY + "-checkout";
const temporaryStorage = new Map();
const cartLockName = CART_STORAGE_KEY + "-update";

export const CART_STORAGE_WARNING = "Your browser is blocking cart storage. Items cannot be kept when you leave this page.";
export function usableCartStorage() {
  for (const name of ["localStorage", "sessionStorage"]) {
    try {
      const storage = window[name];
      const key = CART_STORAGE_KEY + "-storage-check";
      storage.setItem(key, "1");
      storage.removeItem(key);
      return storage;
    } catch {}
  }
  return null;
}

function withCartLock(change) {
  return navigator.locks ? navigator.locks.request(cartLockName, change) : Promise.resolve(change());
}

function fromStorage(name, key) {
  try { return window[name].getItem(key); } catch { return null; }
}

function readStoredList(key) {
  try {
    const value = temporaryStorage.get(key) ?? fromStorage("sessionStorage", key) ?? fromStorage("localStorage", key);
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
    try { sessionStorage.removeItem(key); } catch {}
    temporaryStorage.delete(key);
    return true;
  } catch {
    try {
      sessionStorage.setItem(key, value);
      temporaryStorage.delete(key);
      return true;
    } catch {
      temporaryStorage.set(key, value);
      return false;
    }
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

let pendingCartRepair;

export function readCart(repair = false) {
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
      if (Number.isFinite(previous) && toCents(previous) !== toCents(line.finalUnitPrice)) {
        const original = priceChanges.get(line.key)?.previous ?? previous;
        if (original === line.finalUnitPrice) priceChanges.delete(line.key);
        else priceChanges.set(line.key, { key: line.key, name: line.productName, previous: original, current: line.finalUnitPrice });
        changed = true;
      }
      line.units = Array.from({ length: line.quantity }, (_, index) =>
        item.units?.[index] || `saved:${line.key}:${index}`);
      lines.push(line);
    } catch {
      unavailable.add(item?.productName || catalog.productById(id)?.name || catalog.archivedProductById(id)?.name || id || "An item");
      changed = true;
    }
  }
  const previousNotices = priceChanges.size;
  const keys = new Set(lines.map((line) => line.key));
  for (const key of priceChanges.keys()) if (!keys.has(key)) priceChanges.delete(key);
  if (changed || priceChanges.size !== previousNotices) {
    if (repair || !navigator.locks) {
      storeList(CART_NOTICE_KEY, [...unavailable]);
      storeList(PRICE_NOTICE_KEY, [...priceChanges.values()]);
      saveCart(lines);
    } else if (!pendingCartRepair) {
      pendingCartRepair = withCartLock(() => {
        readCart(true);
        refreshCartUi();
      }).finally(() => { pendingCartRepair = undefined; });
    }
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
    units: item.units,
  }));
  return storeList(CART_STORAGE_KEY, stored);
}

function writeCart(cart) {
  const persisted = saveCart(cart);
  const keys = new Set(cart.map((item) => item.key));
  const changes = cartPriceChanges();
  const remaining = changes.filter((change) => keys.has(change?.key));
  if (remaining.length !== changes.length) storeList(PRICE_NOTICE_KEY, remaining);
  refreshCartUi();
  return persisted;
}

export function rememberPurchasedCart(reference, items, checkoutKey) {
  if (!reference) return;
  return withCartLock(() => {
    const attempts = readStoredList(CHECKOUT_CART_KEY);
    if (attempts.some((snapshot) => snapshot.reference === reference)) return;
    const lines = items.map(({ key, quantity, units }) => ({ key, quantity, units }));
    storeList(CHECKOUT_CART_KEY, [...attempts.slice(-29), { reference, checkoutKey, lines }]);
  });
}

export function clearPurchasedCart(reference) {
  return withCartLock(() => {
    const attempts = readStoredList(CHECKOUT_CART_KEY);
    const current = readCart(true);
    const attempt = attempts.find((snapshot) => snapshot.reference === reference);
    if (!attempt || !Array.isArray(attempt.lines)) return { empty: current.length === 0 };
    // Quantity-only receipts cannot identify a re-added item. Preserve those carts for review.
    if (!navigator.locks || !usableCartStorage() || attempt.lines.some((line) => !Array.isArray(line.units))) {
      return { empty: current.length === 0, checkoutKey: attempt.checkoutKey };
    }
    const paid = new Set(attempt.lines.flatMap((line) => line.units));
    const remaining = current.flatMap((line) => {
      const units = line.units.filter((unit) => !paid.has(unit));
      return units.length ? [{ ...line, units, quantity: units.length }] : [];
    });
    const persisted = writeCart(remaining);
    if (persisted) storeList(CHECKOUT_CART_KEY, attempts.filter((snapshot) => snapshot !== attempt));
    return { empty: (persisted ? remaining : current).length === 0, checkoutKey: attempt.checkoutKey };
  });
}

export function cartLineItems() {
  return readCart()
    .map((item) => ({
      ...item,
      product: item.product || productById(item.productId || item.id),
      price: item.finalUnitPrice || item.price,
      lineTotal: (toCents(item.finalUnitPrice || item.price) * item.quantity) / 100,
    }))
    .filter((item) => item.product && item.price !== null);
}

export function cartSubtotal() {
  return cartLineItems().reduce((total, item) => total + toCents(item.lineTotal), 0) / 100;
}

function addUnits(line, count) {
  const units = [...(line.units || [])];
  while (units.length < count) units.push(crypto.randomUUID());
  return { ...line, units: units.slice(0, count), quantity: count };
}

export function addConfiguredToCart(line, replaceKey = "") {
  return withCartLock(() => {
    const cart = readCart(true);
    const replaced = cart.find((item) => item.key === replaceKey);
    if (replaceKey && !replaced) throw new Error("This item is no longer in your cart. Open your current cart before editing it.");
    const quantity = replaced?.quantity ?? line.quantity;
    const other = cart.filter((item) => item !== replaced);
    const existing = other.find((item) => item.key === line.key);
    if (existing) {
      Object.assign(existing, addUnits(existing, Math.min(10, existing.quantity + quantity)));
    } else {
      const sameOptions = replaced?.key === line.key;
      other.push(addUnits(sameOptions ? replaced : line, quantity));
    }
    const persisted = writeCart(other);
    announceCart(persisted
      ? `${line.productName} ${replaceKey ? "updated in" : "added to"} cart.`
      : CART_STORAGE_WARNING);
    return persisted;
  });
}

export function updateCartItem(cartKey, delta) {
  return withCartLock(() => {
    const cart = readCart(true).map((item) => item.key === cartKey
      ? addUnits(item, Math.max(0, Math.min(10, item.quantity + delta))) : item).filter((item) => item.quantity > 0);
    writeCart(cart);
  });
}

export function removeCartItem(cartKey) {
  return withCartLock(() => writeCart(readCart(true).filter((item) => item.key !== cartKey)));
}

window.addEventListener("storage", (event) => {
  if (event.key === null || [CART_STORAGE_KEY, CART_NOTICE_KEY, PRICE_NOTICE_KEY].includes(event.key)) refreshCartUi();
});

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
