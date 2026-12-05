import { GLOAMWEALD_PRODUCTS as products, PRODUCT_TYPE_CONFIG as productTypes } from "./product-catalog.js";
import { renderProductGrids } from "./storefront-cards.js";
import { escapeHtml, SITE_NAME } from "./storefront-links.js";

export function renderProductTypePage() {
  const root = document.querySelector("[data-product-type-page]");
  if (!root) return;

  const params = new URLSearchParams(location.search);
  const pathParts = location.pathname.split("/").filter(Boolean);
  const typeIndex = pathParts.indexOf("types");
  const slug = params.get("type") || (typeIndex >= 0 ? pathParts[typeIndex + 1] : "");
  const type = Object.hasOwn(productTypes, slug) ? slug
    : Object.keys(productTypes).find((key) => productTypes[key].slug === slug);
  const config = productTypes[type];
  const typeProducts = products.filter((product) => product.type === type);

  if (!config || !typeProducts.length) {
    root.innerHTML = `
      <section class="section product-not-found">
        <p class="eyebrow">A path not yet marked</p>
        <h1>Product type not found</h1>
        <p>This category is not available yet.</p>
        <a class="button button--solid" href="shop.html">Return to shop</a>
      </section>
    `;
    return;
  }

  document.title = `${config.title} | ${SITE_NAME}`;
  root.innerHTML = `
    <header class="page-hero page-hero--shop">
      <p class="eyebrow">By type</p>
      <h1>${escapeHtml(config.title)}</h1>
      <p>${escapeHtml(config.description)}</p>
    </header>
    <section class="section shop-section">
      ${config.buyingGuide?.length ? `
        <details class="type-buying-guide" id="sizing-guide" ${location.hash === "#sizing-guide" ? "open" : ""}>
          <summary>${escapeHtml(config.buyingGuideTitle || "Sizing & customisation guide")}</summary>
          <ul>
            ${config.buyingGuide.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
          </ul>
        </details>
      ` : ""}
      <div class="filter-panel" aria-label="${escapeHtml(config.title)} sorting">
        <fieldset class="filter-group filter-group--sort">
          <legend>Sort by</legend>
          <div class="filter-options filter-options--sort">
            <select class="shop-sort" data-type-sort aria-label="Sort ${escapeHtml(config.title)} products">
              <option value="default">Default</option>
              <option value="price-ascending">Price: Low-to-high</option>
              <option value="price-descending">Price: High-to-low</option>
            </select>
          </div>
        </fieldset>
        <div class="filter-summary">
          <p>Showing ${typeProducts.length} pieces.</p>
        </div>
      </div>
      <div class="product-grid" data-product-grid data-type="${escapeHtml(type)}" data-type-grid></div>
    </section>
  `;

  renderProductGrids();
  initialiseTypePageSorting(root);
}

function initialiseTypePageSorting(root) {
  const grid = root.querySelector("[data-type-grid]");
  const sortSelect = root.querySelector("[data-type-sort]");
  if (!grid || !sortSelect) return;

  const cards = [...grid.querySelectorAll("[data-product]")];
  const defaultOrder = new Map(cards.map((card, index) => [card, index]));
  const params = new URLSearchParams(location.search);
  const requestedSort = params.get("sort") || "default";
  sortSelect.value = [...sortSelect.options].some((option) => option.value === requestedSort)
    ? requestedSort
    : "default";

  function cardPrice(card) {
    const price = Number(card.dataset.priceValue);
    return Number.isFinite(price) ? price : null;
  }

  function sortCards() {
    const sorted = [...cards].sort((a, b) => {
      const priceA = cardPrice(a);
      const priceB = cardPrice(b);
      if (sortSelect.value === "price-ascending") {
        if (priceA === null) return 1;
        if (priceB === null) return -1;
        return priceA - priceB || defaultOrder.get(a) - defaultOrder.get(b);
      }
      if (sortSelect.value === "price-descending") {
        if (priceA === null) return 1;
        if (priceB === null) return -1;
        return priceB - priceA || defaultOrder.get(a) - defaultOrder.get(b);
      }
      return defaultOrder.get(a) - defaultOrder.get(b);
    });

    grid.append(...sorted);

    const next = new URLSearchParams(location.search);
    next.delete("availability");
    sortSelect.value === "default" ? next.delete("sort") : next.set("sort", sortSelect.value);
    history.replaceState(null, "", `${location.pathname}${next.toString() ? `?${next}` : ""}${location.hash}`);
  }

  sortSelect.addEventListener("change", sortCards);
  sortCards();
}
