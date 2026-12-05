import { GLOAMWEALD_PRODUCTS as products, GLOAMWEALD_COLLECTIONS as collections, PRODUCT_TYPE_CONFIG as productTypes,
  PRODUCT_PROFILES as productProfiles, PRODUCT_AESTHETICS as productAesthetics, productDisplayPrice,
  productPriceAmount as productPrice, productSlug, formatMeasurement } from "./product-catalog.js";
import { productAestheticList, productComponentList, productHasLore, SHOP_COMPONENTS } from "./storefront-filters.js";
import { allowPlaceholderPrice, escapeHtml, productUrl } from "./storefront-links.js";
import { renderCardGallery } from "./storefront-gallery.js";

export function productPriceLabel(product) {
  const price = productDisplayPrice(product);
  if (!product.placeholderPrice || productPrice(product) === null) return price;
  return allowPlaceholderPrice ? `Preview price ${price}` : `${price} · Placeholder price`;
}

function productLoreButton(product) {
  if (!productHasLore(product)) return "";

  return `
    <button
      class="lore-button"
      type="button"
      data-lore-open="${escapeHtml(product.id)}"
      aria-label="Read lore for ${escapeHtml(product.name)}"
    >
      <span class="lore-button__label" aria-hidden="true">~ LORE ~</span>
    </button>
  `;
}

function productAction(product) {
  return `
    <div class="product-actions">
      <a
        class="button button--solid"
        href="${escapeHtml(productUrl(product))}"
        data-product-link
        data-product-id="${escapeHtml(product.id)}"
      >View &amp; customise</a>
    </div>
  `;
}

function productCard(product, context) {
  const components = productComponentList(product);
  const componentTags = components
    .map((component) => `<span>${escapeHtml(component)}</span>`)
    .join("");
  const collection = product.collection ? collections[product.collection] : null;
  const collectionTag = collection
    ? `<a class="product-collection-link" href="${escapeHtml(collection.url)}">${escapeHtml(collection.name)}</a>`
    : "";
  const price = productPrice(product);

  return `
    <article
      class="product-card"
      data-product
      data-product-id="${escapeHtml(product.id)}"
      data-product-slug="${escapeHtml(productSlug(product))}"
      data-type="${escapeHtml(product.type)}"
      data-collection="${escapeHtml(product.collection || "")}"
      data-components="${escapeHtml(components.join(" "))}"
      data-price-value="${price === null ? "" : escapeHtml(String(price))}"
    >
      ${renderCardGallery(product, context)}
      <div class="product-details">
        <div class="product-tags" aria-label="Product categories">
          <span>${escapeHtml(productTypes[product.type]?.label || product.type)}</span>
          ${componentTags}
          ${collectionTag}
        </div>
        <div class="product-title-row">
          <div class="product-title-copy">
            <h3><a href="${escapeHtml(productUrl(product))}" data-product-link data-product-id="${escapeHtml(product.id)}">${escapeHtml(product.name)}</a></h3>
            <p class="price">${escapeHtml(productPriceLabel(product))}</p>
          </div>
          ${productLoreButton(product)}
        </div>
        <p class="product-description">${escapeHtml(product.description)}</p>
        ${renderProductSpecs(product, context)}
        ${productAction(product)}
      </div>
    </article>
  `;
}

export function renderProductGrids() {
  document.querySelectorAll("[data-product-grid]").forEach((grid) => {
    const collection = grid.dataset.collection;
    const type = grid.dataset.type;
    const context = grid.hasAttribute("data-shop-grid") ? "shop" : "card";
    const visibleProducts = products.filter((product) => {
      const matchesCollection = !collection || product.collection === collection;
      const matchesType = !type || product.type === type;
      return matchesCollection && matchesType;
    });

    grid.innerHTML = visibleProducts.map((product) => productCard(product, context)).join("");
    grid.removeAttribute("data-grid-loading");
    if (collection && !visibleProducts.length) {
      grid.innerHTML = '<p class="empty-state">There are no pieces in this collection at the moment.</p>';
    }
  });
}

export function productProfileLabel(product) {
  return productProfiles?.[product.profile]?.label || "";
}

export function renderProductSpecs(product, context = "card") {
  const measurements = product.specifications || {};
  const width = measurements.finishedWidthMm ? `${formatMeasurement(measurements.finishedWidthMm)} mm` : "";
  const approximate = (value) => measurements.approximateDimensions && value ? `Approximately ${value}` : value;
  let specs;

  if (context === "shop") {
    const aesthetics = productAestheticList(product)
      .map((id) => productAesthetics?.[id]?.label || id)
      .join(" · ");
    const physicalComponents = (product.components || [])
      .filter((component) => component !== "lore")
      .map((component) => SHOP_COMPONENTS[component] || component);
    specs = [
      ["Profile", productProfileLabel(product)],
      ["Aesthetic", aesthetics],
      ["Components", [product.material, ...physicalComponents].filter(Boolean).join(" · ")],
    ];
  } else if (context === "detail") {
    specs = [
      ["Weave", product.weave],
      ["Profile", productProfileLabel(product)],
      ["Width", approximate(width)],
    ];
  } else {
    const dimensions = [
      width ? `${width} wide` : "",
      measurements.finishedThicknessMm ? `${formatMeasurement(measurements.finishedThicknessMm)} mm thick` : "",
    ].filter(Boolean).join(" × ");
    specs = [
      ["Material", product.material],
      ["Clasp", product.clasp],
      ["Finished length", measurements.advertisedLengthCm ? `${formatMeasurement(measurements.advertisedLengthCm)} cm` : ""],
      ["Dimensions", approximate(dimensions) || product.dimensions],
    ];
  }

  const visibleSpecs = specs.filter(([, value]) => String(value || "").trim());
  if (!visibleSpecs.length) return "";

  return `
    <dl class="product-specs${context === "detail" ? " product-specs--page" : ""}">
      ${visibleSpecs
        .map(([term, value]) => `<div><dt>${escapeHtml(term)}</dt><dd>${escapeHtml(value)}</dd></div>`)
        .join("")}
    </dl>
  `;
}
