import { installCartLink, updateCartCount } from "./src/storefront-cart.js";
import { restoreCatalogueScrollWhenReady, saveCatalogueReturnState } from "./src/storefront-return.js";

installCartLink();
updateCartCount();
restoreCatalogueScrollWhenReady();
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-product-link]")) saveCatalogueReturnState();
});
