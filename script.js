import "./site-shell.js";
import { renderProductGrids } from "./src/storefront-cards.js";
import { initialiseShopFilters } from "./src/storefront-filters.js";
import { initialiseLightbox, initialiseProductGalleries } from "./src/storefront-gallery.js";
import { initialiseLoreDialog } from "./src/storefront-lore.js";
import { initialiseProductPage } from "./src/storefront-product-page.js";
import { renderProductTypePage } from "./src/storefront-type-page.js";

renderProductGrids();
initialiseProductPage();
renderProductTypePage();
initialiseProductGalleries();
initialiseLightbox();
initialiseLoreDialog();
initialiseShopFilters();

document.addEventListener("toggle", (event) => {
  if (event.target.matches(".measuring-guide, .type-buying-guide")) {
    event.target.querySelector("summary")?.setAttribute("aria-expanded", String(event.target.open));
  }
}, true);
