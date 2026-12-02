import * as catalog from "./product-catalog.js?v=2";
import { allowPlaceholderPrice } from "./storefront-links.js";

const { productById } = catalog;
const CART_STORAGE_KEY = allowPlaceholderPrice ? "gloamweald-preview-cart" : "gloamweald-cart";
const CART_NOTICE_KEY = CART_STORAGE_KEY + "-unavailable";

export function cartNotices() {
  try {
    const notices = JSON.parse(localStorage.getItem(CART_NOTICE_KEY) || "[]");
    return Array.isArray(notices) ? notices : [];
  } catch {
    return [];
  }
}

export function dismissCartNotices() {
  localStorage.removeItem(CART_NOTICE_KEY);
}

export function readCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    const lines = [];
    const available = [];
    const unavailable = new Set(cartNotices());
    for (const item of parsed) {
      const id = item?.productId || item?.id;
      try {
        lines.push(catalog.configuredCartLine({ productId: id, quantity: item.quantity, selections: item.selections || {} },
          { allowPlaceholderPrice }));
        available.push(item);
      } catch {
        unavailable.add(item?.productName || catalog.productById(id)?.name || catalog.archivedProductById(id)?.name || id || "An item");
      }
    }
    if (available.length !== parsed.length) {
      localStorage.setItem(CART_NOTICE_KEY, JSON.stringify([...unavailable]));
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(available));
    }
    return lines;
  } catch {
    return [];
  }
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

function writeCart(cart) {
  const stored = cart.map((item) => ({
    key: item.key || item.id,
    id: item.productId || item.id,
    productId: item.productId || item.id,
    productName: item.productName,
    quantity: Math.max(1, Number(item.quantity) || 1),
    basePrice: item.basePrice,
    finalUnitPrice: item.finalUnitPrice || item.price,
    selections: item.selections || {},
    lineSummary: item.lineSummary || "",
  }));
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(stored));
  refreshCartUi();
}

export function clearCart() {
  localStorage.removeItem(CART_STORAGE_KEY);
  refreshCartUi();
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

export function installCartLink() {
  document.querySelectorAll(".site-header nav").forEach((nav) => {
    if (nav.querySelector("[data-cart-link]")) return;

    const link = document.createElement("a");
    link.href = "cart.html";
    link.className = "cart-nav-link";
    link.dataset.cartLink = "";
    link.innerHTML = 'Cart <span class="cart-count" data-cart-count>0</span>';

    if (location.pathname.endsWith("/cart.html") || location.pathname.endsWith("cart.html")) {
      link.setAttribute("aria-current", "page");
    }

    nav.append(link);
  });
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
