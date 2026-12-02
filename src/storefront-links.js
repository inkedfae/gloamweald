import { CURRENCY } from "./money.js";
import { previewConfig } from "../preview-config.js";
import { productSlug, PRODUCT_TYPE_CONFIG as productTypes } from "./product-catalog.js";
import data from "./catalogue-data.js";

export const CONTACT_EMAIL = data.site.contactEmail;
export const SITE_NAME = data.site.name;
export const allowPlaceholderPrice = previewConfig?.previewCheckout === true;
const localStaticPreview = !previewConfig &&
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

export const money = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: CURRENCY,
});

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function productUrl(product) {
  const slug = encodeURIComponent(productSlug(product));
  if (!slug) return "shop.html";
  return localStaticPreview ? `product.html?product=${slug}` : `/products/${slug}`;
}

export function productTypeUrl(type) {
  if (type && localStaticPreview) return `type.html?type=${encodeURIComponent(type)}`;
  const config = productTypes[type];
  return config?.fallbackUrl || (config ? `/types/${encodeURIComponent(config.slug)}` : "shop.html");
}


export function priceDeltaLabel(amount, zero = "Included") {
  const value = Number(amount || 0);
  if (!value) return zero;
  return value < 0 ? money.format(value) : `+${money.format(value)}`;
}

export function addOnPriceLabel(amount) {
  return priceDeltaLabel(amount, "$0");
}
