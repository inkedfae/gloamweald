import { assetUrl } from "./asset-paths.js";
import * as catalog from "./product-catalog.js";
import { addOnPriceLabel, allowPlaceholderPrice, escapeHtml, money, productUrl, SITE_NAME } from "./storefront-links.js";
import { addConfiguredToCart, CART_STORAGE_WARNING, readCart } from "./storefront-cart.js";
import { continueShoppingUrl } from "./storefront-return.js";
import { renderCustomisationForm } from "./storefront-product-options.js";
import { initialiseProductGalleries, renderProductPageGallery, selectedProductImages } from "./storefront-gallery.js";
import { productPriceLabel, productProfileLabel, renderProductSpecs } from "./storefront-cards.js";
import { productLoreSection, scrollToProductLore } from "./storefront-lore.js";

const { GLOAMWEALD_PRODUCTS: products, PRODUCT_TYPE_CONFIG: productTypes, PRODUCT_PROFILES: productProfiles,
  productById, productBySlug } = catalog;

function productSlugFromLocation() {
  const parts = location.pathname.split("/").filter(Boolean);
  const productIndex = parts.indexOf("products");
  if (productIndex === -1) {
    const params = new URLSearchParams(location.search);
    return params.get("slug") || params.get("product") || "";
  }

  try {
    return decodeURIComponent(parts[productIndex + 1] || "");
  } catch {
    return "";
  }
}

function updateProductMeta(product) {
  document.title = `${product.name} | ${SITE_NAME}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) {
    description.setAttribute("content", product.description || `${product.name} by ${SITE_NAME}.`);
  }
  const image = product.images?.[0]?.src;
  if (image) {
    let ogImage = document.querySelector('meta[property="og:image"]');
    if (!ogImage) {
      ogImage = document.createElement("meta");
      ogImage.setAttribute("property", "og:image");
      document.head.append(ogImage);
    }
    if (!ogImage.content) ogImage.content = new URL(image, document.baseURI).href;
  }
}

function renderRelatedWeights(product) {
  if (!product.productFamily || !productProfileLabel(product)) return "";

  const profileOrder = Object.keys(productProfiles);
  const family = products.filter((candidate) =>
    candidate.publication !== "test" &&
    candidate.productFamily === product.productFamily &&
    candidate.type === product.type &&
    productProfileLabel(candidate),
  );
  if (!family.some((candidate) => candidate.profile !== product.profile)) return "";

  family.sort((a, b) => profileOrder.indexOf(a.profile) - profileOrder.indexOf(b.profile));
  const weights = family.map((candidate) => {
    const current = candidate.id === product.id;
    const photo = candidate.images?.[0];
    const content = `
      ${photo ? `<img src="${escapeHtml(photo.src)}" alt="" loading="lazy" />` : ""}
      <span>${escapeHtml(productProfileLabel(candidate))}</span>
    `;
    return current
      ? `<li><span class="weight-option" aria-current="page">${content}</span></li>`
      : `<li><a class="weight-option" href="${escapeHtml(productUrl(candidate))}" aria-label="${escapeHtml(candidate.name)}">${content}</a></li>`;
  });

  return `
    <section class="related-weights" aria-labelledby="product-weights-title">
      <h2 id="product-weights-title">Explore other weights</h2>
      <ul>${weights.join("")}</ul>
    </section>
  `;
}

function productPageAnchor(id) {
  const url = new URL(location.href);
  url.hash = id;
  return url.href;
}

function productPageSelections(form) {
  const data = new FormData(form);
  const length = data.get("length");
  return {
    length: (length === "custom" ? data.get("customLength") : length) || "",
    clasp: data.get("clasp") || "",
    pendant: data.get("pendant") || "",
    extender: data.get("extender") || "no",
  };
}

function setFormControlValue(form, name, value) {
  if (value === undefined || value === null || value === "") return false;

  const controls = Array.from(form.querySelectorAll(`[name="${name}"]`));
  if (!controls.length) return false;

  if (controls.length === 1 && controls[0].tagName === "SELECT") {
    const control = controls[0];
    if (!Array.from(control.options).some((option) => option.value === String(value))) return false;
    control.value = String(value);
    return true;
  }

  const matching = controls.find((control) => control.value === String(value));
  if (matching && "checked" in matching) {
    matching.checked = true;
    return true;
  } else if (controls.length === 1 && controls[0].type !== "radio") {
    controls[0].value = String(value);
    return true;
  }
  return false;
}

function extenderControlValue(product, value) {
  if (value === undefined || value === null || value === "") return "";
  const raw = String(value);
  if (raw === "yes" || raw === "true" || raw === "1") {
    const options = catalog.extenderOptionsForProduct(product);
    return String(options.find((option) => Number(option.value) === 3)?.value || options[0]?.value || "");
  }
  return raw;
}

function applyCartEditParams(form, product) {
  const params = new URLSearchParams(location.search);
  const editCartKey = params.get("editCart") || "";
  const editItem = editCartKey
    ? readCart().find(
        (item) => (item.key || item.id) === editCartKey && item.productId === product.id,
      )
    : null;
  const savedSelections = editItem?.selections || {};

  const length = params.get("length") || savedSelections.length?.value;
  const presetSelected = setFormControlValue(form, "length", length);
  if (setFormControlValue(form, "customLength", length) && !presetSelected) {
    setFormControlValue(form, "length", "custom");
  }
  setFormControlValue(form, "clasp", params.get("clasp") || savedSelections.clasp?.id);
  setFormControlValue(form, "pendant", params.get("pendant") || savedSelections.pendant?.id);

  const savedExtender = savedSelections.extender;
  const extender =
    params.get("extender") ||
    (savedExtender
      ? savedExtender.selected
        ? savedExtender.value || savedExtender.lengthCm || "yes"
        : "no"
      : "");
  setFormControlValue(form, "extender", extenderControlValue(product, extender));

  if (editItem) {
    form.dataset.editCartKey = editCartKey;
    form.dataset.editQuantity = String(editItem.quantity || Number(params.get("quantity")) || 1);
    const button = form.querySelector("[data-product-add-button]");
    if (button) button.textContent = "Update cart";
  }
}

function formHasRequiredSelections(product, selections) {
  const length = product.customisation?.length;
  return !length?.enabled || !length.required || selections.length;
}

function updatePendantGallery(product, pendantId) {
  const gallery = document.querySelector("[data-product-page-gallery]");
  if (!gallery) return;

  const option = catalog.findPendantOption(product, pendantId);
  const variant = Array.isArray(option?.images) ? option.id : "";
  if ((gallery.dataset.pendantGallery || "") === variant) return;

  gallery.dataset.pendantGallery = variant;
  gallery.innerHTML = renderProductPageGallery(product, selectedProductImages(product, variant));
  initialiseProductGalleries(gallery);
}

function updateExtenderSelection(form, product, selections) {
  const field = form.querySelector("[data-extender-field]");
  if (!field) return;

  const control = field.querySelector("[data-extender-control]");
  const note = field.querySelector("[data-extender-note]");
  const options = catalog.extenderOptionsForProduct(product).filter((option) =>
    catalog.claspSupportsExtender(product, selections.clasp, option),
  );
  const allowedValues = new Set(options.map((option) => String(option.value)));
  Array.from(control.options).forEach((option) => {
    option.disabled = option.value !== "no" && !allowedValues.has(option.value);
  });

  const wasRemoved = selections.extender !== "no" && !allowedValues.has(selections.extender);
  if (wasRemoved) {
    control.value = "no";
    selections.extender = "no";
  }
  field.classList.toggle("is-disabled", !options.length);
  note.textContent = wasRemoved
    ? "The extender was removed because it is incompatible with the selected clasp."
    : options.length ? "" : "Extenders are not available with this clasp style.";

  const selected = options.find((option) => String(option.value) === selections.extender);
  const details = field.querySelector("[data-extender-details]");
  if (details) {
    const image = selected?.image || selected?.images?.[0];
    const src = typeof image === "string" ? image : image?.src;
    details.hidden = !selected;
    details.innerHTML = selected ? `
      ${src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(image.alt || selected.name || "Extender")}" loading="lazy" />` : ""}
      ${selected.material ? `<p>${escapeHtml(selected.material)}</p>` : ""}
      ${selected.dimensions ? `<p>${escapeHtml(selected.dimensions)}</p>` : ""}
      ${selected.description ? `<p>${escapeHtml(selected.description)}</p>` : ""}
    ` : "";
  }
}

function updateProductPurchaseForm(form) {
  const product = productById(form.dataset.productId);
  if (!product) return;

  const customLength = form.querySelector("[data-custom-length-field]");
  if (customLength) {
    const active = form.querySelector('[name="length"][value="custom"]').checked;
    customLength.hidden = !active;
    customLength.querySelector("select").disabled = !active;
  }
  const selections = productPageSelections(form);
  updatePendantGallery(product, selections.pendant);
  updateExtenderSelection(form, product, selections);
  const addButton = form.querySelector("[data-product-add-button]");
  const error = form.querySelector("[data-product-form-error]");
  const summary = form.querySelector("[data-price-summary]");
  const wearingLength = form.querySelector("[data-wearing-length]");

  if (!summary) return;

  const heading = product.placeholderPrice ? "Preview price" : "Price";
  const complete = formHasRequiredSelections(product, selections);
  if (!complete) {
    if (addButton) addButton.disabled = true;
    summary.innerHTML = `
      <h3>${heading}</h3>
      <p class="summary-total">Total: ${escapeHtml(productDisplayPrice(product))}</p>
      <p class="field-note">Choose the required options to see the configured price.</p>
    `;
    if (wearingLength) wearingLength.textContent = "";
    if (error) error.textContent = "";
    return;
  }

  try {
    const configuration = catalog.normaliseProductConfiguration(product, selections);
    const total = catalog.configuredUnitAmount(product, configuration);
    if (addButton) addButton.disabled = false;
    if (error) error.textContent = "";
    if (wearingLength) {
      const finishedLength = configuration.length?.estimatedFinishedCm ?? configuration.length?.build?.finishedCm ?? configuration.length?.value;
      const extendedLength = Number(finishedLength) + Number(configuration.extender?.lengthCm);
      wearingLength.textContent = configuration.extender?.selected && Number.isFinite(extendedLength)
        ? `Wearing length with the extender is approximately ${Number(finishedLength).toLocaleString("en-AU", { maximumFractionDigits: 1 })}–${extendedLength.toLocaleString("en-AU", { maximumFractionDigits: 1 })} cm, depending on the usable attachment points.`
        : "";
    }
    summary.innerHTML = `
        <h3>${heading}</h3>
        <dl>
          <div><dt>${escapeHtml(configuration.length?.retailPrice !== undefined
            ? `${product.name} · ${catalog.selectedLengthLabel(configuration.length)}`
            : product.name)}</dt><dd>${money.format(catalog.configuredBaseAmount(product, configuration))}</dd></div>
          ${
            configuration.length?.priceDelta
              ? `<div><dt>${escapeHtml(configuration.length.label)}</dt><dd>${escapeHtml(addOnPriceLabel(configuration.length.priceDelta))}</dd></div>`
              : ""
          }
          ${
            configuration.clasp?.priceDelta
              ? `<div><dt>${escapeHtml(configuration.clasp.label)}</dt><dd>${escapeHtml(addOnPriceLabel(configuration.clasp.priceDelta))}</dd></div>`
              : ""
          }
          ${
            configuration.pendant
              ? `<div><dt>Pendant: ${escapeHtml(configuration.pendant.label)}</dt><dd>${escapeHtml(addOnPriceLabel(configuration.pendant.priceDelta))}</dd></div>`
              : ""
          }
          ${
            configuration.extender?.selected
              ? `<div><dt>${escapeHtml(configuration.extender.label)}</dt><dd>${escapeHtml(addOnPriceLabel(configuration.extender.priceDelta))}</dd></div>`
              : ""
          }
          <div class="summary-total"><dt>Total</dt><dd>${money.format(total)}</dd></div>
        </dl>
    `;
  } catch (validationError) {
    if (addButton) addButton.disabled = true;
    if (wearingLength) wearingLength.textContent = "";
    summary.innerHTML = "";
    if (error) error.textContent = validationError.message;
  }
}

function renderProductPage() {
  const root = document.querySelector("[data-product-page]");
  if (!root) return;

  document.querySelector(".skip-link")?.setAttribute("href", productPageAnchor(root.id));
  const slug = productSlugFromLocation();
  const product = productBySlug(slug) || catalog.publishedProductForLegacySlug(slug);
  if (!product) {
    const archived = catalog.isArchivedProductSlug(slug);
    root.innerHTML = `
      <section class="section product-not-found">
        <p class="eyebrow">Lost in the trees</p>
        <h1>${archived ? "This design is archived" : "Product not found"}</h1>
        <p>${archived ? "Browse the shop to see the current catalogue." : "This piece may have moved, changed name, or not yet made it out of the weald."}</p>
        <a class="button button--solid" href="shop.html">Return to shop</a>
      </section>
    `;
    return;
  }

  const continueUrl = continueShoppingUrl(product);
  const returnPath = continueUrl.split(/[?#]/, 1)[0];
  const shopUrl = ["/shop", "/shop.html"].includes(returnPath) ? continueUrl : "shop.html";

  updateProductMeta(product);
  root.innerHTML = `
    <section class="section product-page">
      <a class="quiet-button product-back-link" href="${escapeHtml(continueUrl)}" data-continue-shopping>Continue shopping</a>
      <div class="product-page-layout">
        <div class="product-page__media-stack">
          <div class="product-page__media" data-product-page-gallery>
            ${renderProductPageGallery(product)}
          </div>
          ${productLoreSection(product)}
        </div>
        <div class="product-page__details">
          <div class="product-page__heading">
            <p class="eyebrow">${escapeHtml(productTypes[product.type]?.label || product.type)}</p>
            <h1>${escapeHtml(product.name)}</h1>
          </div>
          <div class="product-page__info">
            <p class="price product-page-price">${escapeHtml(productPriceLabel(product))}</p>
            <p>${escapeHtml(product.description)}</p>
            ${renderRelatedWeights(product)}
            ${renderProductSpecs(product, "detail")}
            ${renderCustomisationForm(product)}
            <a class="button product-page__return" href="${escapeHtml(shopUrl)}">Return to shop</a>
          </div>
        </div>
      </div>
    </section>
  `;

  root.querySelectorAll("[data-product-form]").forEach((form) => {
    applyCartEditParams(form, product);
    updateProductPurchaseForm(form);
  });
  if (location.hash === "#lore") {
    requestAnimationFrame(scrollToProductLore);
  }
}

function installAddToCartDialog() {
  if (document.querySelector("#add-to-cart-dialog")) return;

  document.body.insertAdjacentHTML(
    "beforeend",
    `
      <dialog class="cart-confirmation-dialog" id="add-to-cart-dialog" aria-labelledby="cart-confirmation-title">
        <div class="cart-confirmation-panel">
          <button class="cart-confirmation-close" type="button" data-cart-confirm-close aria-label="Close added-to-cart message">
            <span aria-hidden="true">&times;</span>
          </button>
          <h2 id="cart-confirmation-title">Added to your cart</h2>
          <div data-cart-confirm-body></div>
          <div class="cart-confirmation-actions">
            <button class="button" type="button" data-cart-confirm-continue>Continue shopping</button>
            <a class="button button--solid" href="cart.html">View cart</a>
          </div>
        </div>
      </dialog>
    `,
  );
}

const cartConfirmState = {
  opener: null,
  product: null,
};

function openAddToCartDialog(line, product, opener, action, canKeepCart) {
  const dialog = document.querySelector("#add-to-cart-dialog");
  const body = dialog?.querySelector("[data-cart-confirm-body]");
  const title = dialog?.querySelector("#cart-confirmation-title");
  if (!dialog || !body) return;

  const image = selectedProductImages(product, line.selections.pendant?.id)[0];
  cartConfirmState.opener = opener || null;
  cartConfirmState.product = product;
  if (title) title.textContent = !canKeepCart ? "Cart storage unavailable" : action === "updated" ? "Updated your cart" : "Added to your cart";

  body.innerHTML = `
    ${canKeepCart ? "" : `<p role="status">${CART_STORAGE_WARNING}</p>`}
    <div class="cart-confirmation-item">
      ${
        image
          ? `<img src="${escapeHtml(assetUrl(image.src))}" alt="${escapeHtml(image.alt)}" />`
          : `<div class="cart-confirmation-placeholder" aria-hidden="true"></div>`
      }
      <div>
        <h3>${escapeHtml(line.productName)}</h3>
        ${line.lineSummary ? `<p>${escapeHtml(line.lineSummary)}</p>` : ""}
        <strong>${money.format(line.finalUnitPrice)}</strong>
      </div>
    </div>
  `;

  if (typeof dialog.showModal === "function") {
    dialog.showModal();
    document.documentElement.classList.add("lightbox-open");
    dialog.querySelector("[data-cart-confirm-continue]")?.focus();
  }
}

function closeAddToCartDialog() {
  const dialog = document.querySelector("#add-to-cart-dialog");
  if (!dialog?.open) return;
  dialog.close();
}

export function initialiseProductPage() {
  if (!document.querySelector("[data-product-page]")) return;
  installAddToCartDialog();
  renderProductPage();

  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-cart-confirm-close]")) {
      closeAddToCartDialog();
      return;
    }

    if (event.target.closest("[data-cart-confirm-continue]")) {
      const product = cartConfirmState.product;
      const url = continueShoppingUrl(product);
      closeAddToCartDialog();
      window.location.assign(url);
    }
  });

  document.addEventListener("change", (event) => {
    const form = event.target.closest("[data-product-form]");
    if (!form) return;
    if (event.target.name === "length" && event.target.value !== "custom") {
      setFormControlValue(form, "customLength", event.target.value);
    }
    updateProductPurchaseForm(form);
  });

  document.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-product-form]");
    if (!form) return;

    event.preventDefault();
    const product = productById(form.dataset.productId);
    const error = form.querySelector("[data-product-form-error]");
    const addButton = form.querySelector("[data-product-add-button]");
    if (!product) return;

    if (!catalog.canPurchaseProduct(product, { allowPlaceholderPrice })) {
      updateProductPurchaseForm(form);
      return;
    }

    try {
      const editCartKey = form.dataset.editCartKey || "";
      const quantity = Number(form.dataset.editQuantity || 1) || 1;
      const line = catalog.configuredCartLine({
        productId: product.id,
        quantity,
        selections: productPageSelections(form),
      }, { allowPlaceholderPrice });
      const persisted = await addConfiguredToCart(line, editCartKey);
      updateProductPurchaseForm(form);
      openAddToCartDialog(line, product, addButton, editCartKey ? "updated" : "added", persisted);
    } catch (validationError) {
      updateProductPurchaseForm(form);
      if (error) error.textContent = validationError.message;
    }
  });

  document.querySelector("#add-to-cart-dialog")?.addEventListener("click", (event) => {
    if (event.target.id === "add-to-cart-dialog") closeAddToCartDialog();
  });

  document.querySelector("#add-to-cart-dialog")?.addEventListener("close", () => {
    document.documentElement.classList.remove("lightbox-open");
    cartConfirmState.opener?.focus?.();
    cartConfirmState.opener = null;
  });
}
