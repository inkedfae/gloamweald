import { productTypeUrl } from "./storefront-links.js";

const RETURN_STORAGE_KEY = "gloamweald-catalog-return";

function catalogueReturnState() {
  return {
    url: `${location.pathname}${location.search}${location.hash}`,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    timestamp: Date.now(),
  };
}

export function saveCatalogueReturnState() {
  try {
    sessionStorage.setItem(RETURN_STORAGE_KEY, JSON.stringify(catalogueReturnState()));
  } catch {
    /* Continue without return-state persistence if storage is unavailable. */
  }
}

function savedReturnState() {
  try {
    return JSON.parse(sessionStorage.getItem(RETURN_STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}

export function continueShoppingUrl(product) {
  const state = savedReturnState();
  if (state?.url && Date.now() - Number(state.timestamp || 0) < 1000 * 60 * 60) {
    return state.url;
  }
  return productTypeUrl(product?.type);
}

export function restoreCatalogueScrollWhenReady() {
  const state = savedReturnState();
  const current = `${location.pathname}${location.search}${location.hash}`;
  if (!state?.url || state.url !== current) return;

  window.setTimeout(() => {
    window.scrollTo({
      left: Number(state.scrollX) || 0,
      top: Number(state.scrollY) || 0,
      behavior: "auto",
    });
  }, 80);
}
