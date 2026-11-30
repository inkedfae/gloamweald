(() => {
  "use strict";

  const catalog = window.GloamwealdCatalog || {};
  const products = window.GLOAMWEALD_PRODUCTS || [];
  const collections = window.GLOAMWEALD_COLLECTIONS || {};
  const productTypes = window.GLOAMWEALD_PRODUCT_TYPES || {};
  const localStaticPreview = !catalog.checkoutConfig &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const CART_STORAGE_KEY = catalog.previewCheckout === true ? "gloamweald-preview-cart" : "gloamweald-cart";
  const RETURN_STORAGE_KEY = "gloamweald-catalog-return";
  const CONTACT_EMAIL = "gloamweald@gmail.com";
  const SHOP_COMPONENTS = { gemstone: "Gemstone", bone: "Bone", glass: "Glass", lore: "Lore" };
  const LORE_MIN_SCALE = 0.85;
  const LORE_MAX_SCALE = 1.45;
  const LORE_SCALE_STEP = 0.08;

  const money = new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
  });

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function moneyValue(amount) {
    return Number(amount || 0).toFixed(2);
  }

  function productPrice(product) {
    const catalogueAmount = catalog.productPriceAmount?.(product);
    if (Number.isFinite(catalogueAmount)) return catalogueAmount;

    const match = String(product?.displayPrice || product?.price || "").match(/\$?\s*([0-9]+(?:\.[0-9]{1,2})?)/);
    return match ? Number(match[1]) : null;
  }

  function productDisplayPrice(product) {
    return catalog.productDisplayPrice?.(product) || product?.displayPrice || product?.price || "Price on enquiry";
  }

  function productPriceLabel(product) {
    const price = productDisplayPrice(product);
    if (product.publication === "test") return `${price} · Test product`;
    if (!product.placeholderPrice || productPrice(product) === null) return price;
    return catalog.previewCheckout === true ? `Preview price ${price}` : `${price} · Placeholder price`;
  }

  function productById(id) {
    return catalog.productById?.(id) || products.find((product) => product.id === id);
  }

  function productBySlug(slug) {
    return catalog.productBySlug?.(slug) || products.find((product) => (product.slug || product.id) === slug);
  }

  function productSlug(product) {
    return catalog.productSlug?.(product) || product?.slug || product?.id || "";
  }

  function productUrl(product) {
    const slug = encodeURIComponent(productSlug(product));
    if (!slug) return "shop.html";
    return localStaticPreview ? `product.html?product=${slug}` : `/products/${slug}`;
  }

  function productTypeUrl(type) {
    if (type && localStaticPreview) return `type.html?type=${encodeURIComponent(type)}`;
    const config = productTypes[type];
    return config?.fallbackUrl || (type ? `/types/${encodeURIComponent(type)}` : "shop.html");
  }

  function contactPageLink(label, className = "quiet-button") {
    return `<a class="${className}" href="contact.html" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
  }

  function productHasLore(product) {
    return typeof product?.lore === "string" && product.lore.trim().length > 0;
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

  function productComponentList(product) {
    const components = [...(product?.components || [])];
    if (productHasLore(product) && !components.includes("lore")) components.push("lore");
    return components;
  }

  function loreTextHtml(lore) {
    return String(lore)
      .split(/\n{2,}/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
      .join("");
  }

  function loreCssValue(value) {
    const color = String(value || "").trim();
    if (!color || /[;{}<>]/.test(color)) return "";
    return color;
  }

  function productThumbnailMarkup(product) {
    const image = product?.images?.[0];
    return image
      ? `<img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt)}" loading="lazy" />`
      : `<span class="lore-dialog__product-thumbnail-placeholder" aria-hidden="true">No image yet</span>`;
  }

  function loreRelatedProductHtml(product) {
    return `
      <a
        class="lore-dialog__product-link"
        href="${escapeHtml(productUrl(product))}"
        data-product-link
        data-product-id="${escapeHtml(product.id)}"
      >
        <span class="lore-dialog__product-thumbnail">${productThumbnailMarkup(product)}</span>
        <span class="lore-dialog__product-name">${escapeHtml(product.name)}</span>
      </a>
    `;
  }

  function readCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];

      return parsed
        .map((item) => {
          try {
            if (catalog.configuredCartLine) {
              return catalog.configuredCartLine({
                productId: item.productId || item.id,
                quantity: item.quantity,
                selections: item.selections || {},
              });
            }

            const product = productById(item.productId || item.id);
            const price = productPrice(product);
            if (!product?.orderable || price === null) return null;
            return {
              id: product.id,
              key: product.id,
              productId: product.id,
              productName: product.name,
              quantity: Math.max(1, Number(item.quantity) || 1),
              basePrice: price,
              finalUnitPrice: price,
              price,
              selections: {},
              lineSummary: "",
              product,
            };
          } catch (error) {
            console.warn("Removed invalid cart item.", error);
            return null;
          }
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  function updateCartCount() {
    const count = readCart().reduce((total, item) => total + item.quantity, 0);
    document.querySelectorAll("[data-cart-count]").forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count === 0;
      badge.setAttribute("aria-label", `${count} item${count === 1 ? "" : "s"} in cart`);
    });
  }

  function refreshCartUi() {
    updateCartCount();
    window.GloamwealdCheckout?.renderCartPage?.();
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

  function clearCart() {
    localStorage.removeItem(CART_STORAGE_KEY);
    refreshCartUi();
  }

  function cartLineItems() {
    return readCart()
      .map((item) => ({
        ...item,
        product: item.product || productById(item.productId || item.id),
        price: item.finalUnitPrice || item.price,
        lineTotal: Math.round((item.finalUnitPrice || item.price) * item.quantity * 100) / 100,
      }))
      .filter((item) => item.product && item.price !== null);
  }

  function cartSubtotal() {
    return cartLineItems().reduce((total, item) => total + item.lineTotal, 0);
  }

  function addConfiguredToCart(line, replaceKey = "") {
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

  function updateCartItem(cartKey, quantity) {
    const cart = readCart()
      .map((item) =>
        (item.key || item.id) === cartKey
          ? { ...item, quantity: Math.max(0, quantity) }
          : item,
      )
      .filter((item) => item.quantity > 0);
    writeCart(cart);
  }

  function removeCartItem(cartKey) {
    writeCart(readCart().filter((item) => (item.key || item.id) !== cartKey));
  }

  function installCartLink() {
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

  function catalogueReturnState() {
    return {
      url: `${location.pathname}${location.search}${location.hash}`,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      timestamp: Date.now(),
    };
  }

  function saveCatalogueReturnState() {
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

  function continueShoppingUrl(product) {
    const state = savedReturnState();
    if (state?.url && Date.now() - Number(state.timestamp || 0) < 1000 * 60 * 60) {
      return state.url;
    }
    return productTypeUrl(product?.type);
  }

  function restoreCatalogueScrollWhenReady() {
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

  function productMedia(product, context) {
    if (product.images?.length) {
      // The second catalogue photo is the hover preview for the first slide on desktop shop cards.
      const hoverPhoto = context === "shop" && window.matchMedia("(hover: hover) and (pointer: fine)").matches
        ? product.images[1]
        : null;
      const images = product.images
        .map(
          (image, index) => `
            <button
              class="product-photo"
              type="button"
              data-lightbox-open="${escapeHtml(product.id)}"
              data-image-index="${index}"
              aria-label="Open image ${index + 1} of ${product.images.length} for ${escapeHtml(product.name)} full-screen"
            >
              <img
                src="${escapeHtml(image.src)}"
                alt="${escapeHtml(image.alt)}"
                ${index === 0 ? "" : 'loading="lazy"'}
              />
              ${index === 0 && hoverPhoto
                ? `<span class="shop-photo-hover" aria-hidden="true">
                    <img src="${escapeHtml(hoverPhoto.src)}" alt="" loading="lazy" />
                  </span>`
                : ""}
            </button>
          `,
        )
        .join("");
      const controls =
        product.images.length > 1
          ? `
            <button
              class="gallery-arrow gallery-arrow--previous"
              type="button"
              data-gallery-nav="-1"
              aria-label="Previous ${escapeHtml(product.name)} photograph"
              disabled
            ><span aria-hidden="true">&lsaquo;</span></button>
            <button
              class="gallery-arrow gallery-arrow--next"
              type="button"
              data-gallery-nav="1"
              aria-label="Next ${escapeHtml(product.name)} photograph"
            ><span aria-hidden="true">&rsaquo;</span></button>
          `
          : "";

      return `
        <div class="product-visual product-visual--photo">
          <div
            class="product-gallery"
            tabindex="0"
            data-product-gallery
            ${hoverPhoto ? "data-shop-photo-at-start" : ""}
            aria-label="${escapeHtml(product.name)} product photographs"
          >
            ${images}
          </div>
          ${controls}
        </div>
      `;
    }

    return `
      <div
        class="product-visual product-visual--${escapeHtml(product.visual || "classic")}"
        role="img"
        aria-label="Photography placeholder for ${escapeHtml(product.name)}"
      >
        <span>Photography coming soon</span>
        <i aria-hidden="true"></i>
      </div>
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
        ${productMedia(product, context)}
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

  function renderProductGrids() {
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
      if (collection && !visibleProducts.length) {
        grid.innerHTML = '<p class="empty-state">There are no pieces in this collection at the moment.</p>';
      }
    });
  }

  function updateGalleryButtons(gallery) {
    const visual = gallery.closest(".product-visual");
    const previous = visual?.querySelector('[data-gallery-nav="-1"]');
    const next = visual?.querySelector('[data-gallery-nav="1"]');
    if (!previous || !next) return;

    const maximum = gallery.scrollWidth - gallery.clientWidth;
    const atStart = gallery.scrollLeft <= 2;
    previous.disabled = atStart;
    next.disabled = gallery.scrollLeft >= maximum - 2;
    if (gallery.querySelector(".shop-photo-hover")) {
      gallery.toggleAttribute("data-shop-photo-at-start", atStart);
    }
  }

  function handleGalleryScroll(event) {
    updateGalleryButtons(event.currentTarget);
  }

  function initialiseProductGalleries(root = document) {
    root.querySelectorAll("[data-product-gallery]").forEach((gallery) => {
      gallery.addEventListener("scroll", handleGalleryScroll, {
        passive: true,
      });
      updateGalleryButtons(gallery);
    });
  }

  function installLightbox() {
    if (document.querySelector("#image-lightbox")) return;

    document.body.insertAdjacentHTML(
      "beforeend",
      `
        <dialog class="image-lightbox" id="image-lightbox" aria-labelledby="lightbox-title">
          <h2 class="visually-hidden" id="lightbox-title">Product photographs</h2>
          <button class="lightbox-close" type="button" data-lightbox-close>
            <span aria-hidden="true">&times;</span>
            <span class="visually-hidden">Close full-screen image viewer</span>
          </button>
          <div class="lightbox-stage">
            <button
              class="lightbox-arrow lightbox-arrow--previous"
              type="button"
              data-lightbox-nav="-1"
              aria-label="Previous photograph"
            ><span aria-hidden="true">&lsaquo;</span></button>
            <button
              class="lightbox-arrow lightbox-arrow--next"
              type="button"
              data-lightbox-nav="1"
              aria-label="Next photograph"
            ><span aria-hidden="true">&rsaquo;</span></button>
            <div
              class="lightbox-track"
              data-lightbox-track
              tabindex="0"
              aria-label="Full-screen product photographs"
            ></div>
          </div>
          <p class="lightbox-counter" data-lightbox-counter aria-live="polite"></p>
        </dialog>
      `,
    );
  }

  function installLoreDialog() {
    if (document.querySelector("#product-lore-dialog")) return;

    document.body.insertAdjacentHTML(
      "beforeend",
      `
        <dialog class="lore-dialog" id="product-lore-dialog" aria-labelledby="product-lore-title" aria-describedby="product-lore-copy">
          <aside class="lore-dialog__related-products" data-lore-related-panel hidden></aside>
          <div class="lore-dialog__panel" data-lore-panel>
            <button class="lore-dialog__close" type="button" data-lore-close aria-label="Close lore">
              <span aria-hidden="true">&times;</span>
            </button>
            <p class="lore-dialog__eyebrow">From the Gloamweald</p>
            <h2 id="product-lore-title" data-lore-title></h2>
            <div class="lore-dialog__tools" aria-label="Lore text size">
              <span>Text size</span>
              <button type="button" data-lore-zoom="-1" aria-label="Decrease lore text size">&minus;</button>
              <button type="button" data-lore-zoom="1" aria-label="Increase lore text size">+</button>
            </div>
            <div class="lore-dialog__scroll" tabindex="0" data-lore-scroll>
              <div class="lore-dialog__copy" id="product-lore-copy" data-lore-copy></div>
            </div>
            <p class="lore-dialog__weald-link">
              <a href="weald.html">Read more about the Gloamweald</a>
            </p>
          </div>
        </dialog>
      `,
    );
  }

  const lightboxState = {
    images: [],
  };

  const loreState = {
    opener: null,
    scale: 1,
    pinchStartDistance: null,
    pinchStartScale: 1,
    scrollX: 0,
    scrollY: 0,
  };
  let productLoreGlowTimer = null;

  function lightboxElements() {
    return {
      dialog: document.querySelector("#image-lightbox"),
      title: document.querySelector("#lightbox-title"),
      track: document.querySelector("[data-lightbox-track]"),
      counter: document.querySelector("[data-lightbox-counter]"),
      previous: document.querySelector('[data-lightbox-nav="-1"]'),
      next: document.querySelector('[data-lightbox-nav="1"]'),
    };
  }

  function loreElements() {
    return {
      dialog: document.querySelector("#product-lore-dialog"),
      title: document.querySelector("[data-lore-title]"),
      copy: document.querySelector("[data-lore-copy]"),
      scroll: document.querySelector("[data-lore-scroll]"),
      close: document.querySelector("[data-lore-close]"),
      relatedProducts: document.querySelector("[data-lore-related-panel]"),
    };
  }

  function currentWindowScroll() {
    return {
      x: window.scrollX || window.pageXOffset || 0,
      y: window.scrollY || window.pageYOffset || 0,
    };
  }

  function restoreWindowScroll(x = loreState.scrollX, y = loreState.scrollY) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    window.scrollTo(x, y);
  }

  function focusWithoutScroll(element) {
    if (!element) return;
    try {
      element.focus({ preventScroll: true });
    } catch {
      element.focus();
    }
  }

  function triggerProductLoreGlow(target = document.querySelector("#lore")) {
    if (!target) return;
    window.clearTimeout(productLoreGlowTimer);
    target.classList.remove("is-lore-glowing");
    void target.offsetWidth;
    target.classList.add("is-lore-glowing");
    productLoreGlowTimer = window.setTimeout(() => {
      target.classList.remove("is-lore-glowing");
    }, 520);
  }

  function scrollToProductLore() {
    const target = document.querySelector("#lore");
    if (!target) return;

    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    target.scrollIntoView({
      block: "start",
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
    triggerProductLoreGlow(target);

    try {
      history.replaceState(null, "", `${location.pathname}${location.search}#lore`);
    } catch {
      /* Keep the visual behavior even if history cannot be updated. */
    }
  }

  function clamp(number, min, max) {
    return Math.min(max, Math.max(min, number));
  }

  function setLoreScale(scale) {
    const { dialog } = loreElements();
    loreState.scale = clamp(scale, LORE_MIN_SCALE, LORE_MAX_SCALE);
    dialog?.style.setProperty("--lore-text-scale", loreState.scale.toFixed(2));
  }

  function adjustLoreScale(amount) {
    setLoreScale(loreState.scale + amount);
  }

  function touchDistance(touches) {
    const [first, second] = touches;
    const x = second.clientX - first.clientX;
    const y = second.clientY - first.clientY;
    return Math.hypot(x, y);
  }

  function applyLoreTheme(product) {
    const { dialog } = loreElements();
    if (!dialog) return;

    const accent = loreCssValue(product?.loreAccent);
    const glow = loreCssValue(product?.loreGlow);
    const accentPale = loreCssValue(product?.loreAccentPale);

    if (accent) {
      dialog.style.setProperty("--lore-accent", accent);
    } else {
      dialog.style.removeProperty("--lore-accent");
    }

    if (glow) {
      dialog.style.setProperty("--lore-glow", glow);
    } else {
      dialog.style.removeProperty("--lore-glow");
    }

    if (accentPale) {
      dialog.style.setProperty("--lore-accent-pale", accentPale);
    } else {
      dialog.style.removeProperty("--lore-accent-pale");
    }
  }

  function relatedProductsForLoreOpener(opener) {
    const ids = String(opener?.dataset?.loreRelatedProducts || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);

    const seen = new Set();
    return ids
      .map((id) => productById(id))
      .filter((product) => {
        if (!product || seen.has(product.id)) return false;
        seen.add(product.id);
        return true;
      });
  }

  function renderLoreRelatedProducts(opener) {
    const { dialog, relatedProducts } = loreElements();
    if (!relatedProducts) return;

    const related = relatedProductsForLoreOpener(opener);
    if (!related.length) {
      relatedProducts.hidden = true;
      relatedProducts.innerHTML = "";
      dialog?.classList.remove("lore-dialog--with-related-products");
      return;
    }

    relatedProducts.hidden = false;
    relatedProducts.innerHTML = `
      <p class="lore-dialog__related-title">${related.length > 1 ? "Related pieces" : "Related piece"}</p>
      <div class="lore-dialog__related-list">
        ${related.map(loreRelatedProductHtml).join("")}
      </div>
    `;
    dialog?.classList.add("lore-dialog--with-related-products");
  }

  function lightboxIndex(track) {
    if (!track?.clientWidth) return 0;
    return Math.round(track.scrollLeft / track.clientWidth);
  }

  function updateLightboxControls() {
    const { track, counter, previous, next } = lightboxElements();
    if (!track || !lightboxState.images.length) return;

    const index = lightboxIndex(track);
    const maximumIndex = lightboxState.images.length - 1;
    if (previous) {
      previous.disabled = index <= 0;
      previous.hidden = maximumIndex <= 0;
    }
    if (next) {
      next.disabled = index >= maximumIndex;
      next.hidden = maximumIndex <= 0;
    }
    if (counter) counter.textContent = `${index + 1} / ${lightboxState.images.length}`;
  }

  function moveLightbox(direction) {
    const { track } = lightboxElements();
    track?.scrollBy({
      left: direction * track.clientWidth,
      behavior: "smooth",
    });
  }

  function openLightbox(productId, imageIndex, pendantId) {
    const product = productById(productId);
    const images = selectedProductImages(product, pendantId);
    if (!images.length) return;

    const { dialog, title, track } = lightboxElements();
    if (!dialog || !track) return;

    lightboxState.images = images;
    if (title) title.textContent = `${product.name} photographs`;
    track.innerHTML = images
      .map(
        (image) => `
          <div class="lightbox-slide">
            <img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt)}" />
          </div>
        `,
      )
      .join("");

    document.documentElement.classList.add("lightbox-open");
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    requestAnimationFrame(() => {
      track.scrollLeft = imageIndex * track.clientWidth;
      updateLightboxControls();
      dialog.querySelector("[data-lightbox-close]")?.focus();
    });
  }

  function openLore(productId, opener) {
    const product = opener?.hasAttribute("data-archived-lore")
      ? catalog.archivedProductById?.(productId)
      : productById(productId);
    if (!productHasLore(product)) return;

    const { dialog, title, copy, scroll, close } = loreElements();
    if (!dialog || !title || !copy) return;

    const position = currentWindowScroll();
    loreState.scrollX = position.x;
    loreState.scrollY = position.y;
    loreState.opener = opener || null;
    setLoreScale(1);
    applyLoreTheme(product);
    renderLoreRelatedProducts(opener);
    title.innerHTML = escapeHtml(product.name);
    copy.innerHTML = loreTextHtml(product.lore);
    if (scroll) scroll.scrollTop = 0;

    document.documentElement.classList.add("lightbox-open");
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    restoreWindowScroll();

    requestAnimationFrame(() => {
      focusWithoutScroll(close);
      restoreWindowScroll();
    });
  }

  function closeLightbox() {
    const { dialog } = lightboxElements();
    if (!dialog) return;
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      cleanupLightbox();
    }
  }

  function closeLore() {
    const { dialog } = loreElements();
    if (!dialog) return;
    if (typeof dialog.close === "function") {
      dialog.close();
    } else {
      dialog.removeAttribute("open");
      cleanupLore();
    }
  }

  function cleanupLightbox() {
    const { track } = lightboxElements();
    document.documentElement.classList.remove("lightbox-open");
    lightboxState.images = [];
    if (track) track.innerHTML = "";
  }

  function cleanupLore() {
    const { title, copy, dialog, relatedProducts } = loreElements();
    const scrollX = loreState.scrollX;
    const scrollY = loreState.scrollY;
    document.documentElement.classList.remove("lightbox-open");
    if (title) title.textContent = "";
    if (copy) copy.innerHTML = "";
    if (relatedProducts) {
      relatedProducts.hidden = true;
      relatedProducts.innerHTML = "";
    }
    dialog?.classList.remove("lore-dialog--with-related-products");
    dialog?.style.removeProperty("--lore-text-scale");
    dialog?.style.removeProperty("--lore-accent");
    dialog?.style.removeProperty("--lore-glow");
    dialog?.style.removeProperty("--lore-accent-pale");
    loreState.scale = 1;
    loreState.pinchStartDistance = null;
    loreState.pinchStartScale = 1;

    const opener = loreState.opener;
    loreState.opener = null;
    if (opener?.isConnected) focusWithoutScroll(opener);
    restoreWindowScroll(scrollX, scrollY);
    loreState.scrollX = 0;
    loreState.scrollY = 0;
  }

  function initialiseLightbox() {
    installLightbox();
    const { dialog, track } = lightboxElements();

    track?.addEventListener("scroll", updateLightboxControls, {
      passive: true,
    });

    dialog?.addEventListener("click", (event) => {
      if (event.target === dialog) closeLightbox();
    });

    dialog?.addEventListener("close", cleanupLightbox);

    dialog?.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveLightbox(-1);
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        moveLightbox(1);
      }
    });
  }

  function initialiseLoreDialog() {
    installLoreDialog();
    const { dialog, scroll } = loreElements();

    dialog?.addEventListener("click", (event) => {
      if (event.target === dialog) closeLore();
    });

    dialog?.addEventListener("close", cleanupLore);

    scroll?.addEventListener(
      "wheel",
      (event) => {
        if (!event.ctrlKey && !event.metaKey && !event.altKey) return;
        event.preventDefault();
        adjustLoreScale(event.deltaY < 0 ? LORE_SCALE_STEP : -LORE_SCALE_STEP);
      },
      { passive: false },
    );

    scroll?.addEventListener(
      "touchstart",
      (event) => {
        if (event.touches.length !== 2) return;
        loreState.pinchStartDistance = touchDistance(event.touches);
        loreState.pinchStartScale = loreState.scale;
      },
      { passive: true },
    );

    scroll?.addEventListener(
      "touchmove",
      (event) => {
        if (event.touches.length !== 2 || !loreState.pinchStartDistance) return;
        event.preventDefault();
        const ratio = touchDistance(event.touches) / loreState.pinchStartDistance;
        setLoreScale(loreState.pinchStartScale * ratio);
      },
      { passive: false },
    );

    scroll?.addEventListener(
      "touchend",
      () => {
        loreState.pinchStartDistance = null;
      },
      { passive: true },
    );
  }

  function initialiseShopFilters() {
    const panel = document.querySelector("[data-shop-filters]");
    const grid = document.querySelector("[data-shop-grid]");
    if (!panel || !grid) return;

    const search = panel.querySelector("#shop-search");
    const clearSearch = panel.querySelector(".shop-search-clear");
    const sort = panel.querySelector("#shop-sort");
    const status = panel.querySelector("#filter-status");
    const clear = panel.querySelector("#clear-filters");
    const empty = document.querySelector("#empty-state");
    const scrollTopButton = document.querySelector(".shop-scroll-top");
    const profiles = catalog.productProfiles || {};
    const aesthetics = catalog.productAesthetics || {};
    const profileOrder = Object.keys(profiles);
    const searchable = (value) => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const productsById = new Map(products.map((product) => [product.id, product]));

    const cards = [...grid.querySelectorAll("[data-product]")].map((card, index) => {
      const product = productsById.get(card.dataset.productId);
      return {
        card,
        index,
        price: card.dataset.priceValue === "" ? null : Number(card.dataset.priceValue),
        profile: profileOrder.indexOf(product.profile),
        searchText: searchable([
          product.name,
          product.description,
          product.material,
          product.weave,
          productTypes[product.type]?.label,
          profiles[product.profile]?.label,
        ].join(" ")),
        facets: {
          type: [product.type],
          profile: product.profile ? [product.profile] : [],
          aesthetic: productAestheticList(product),
          component: productComponentList(product),
        },
      };
    });

    // Preserve old component URLs even if their pieces are currently archived.
    const groupLabels = {
      type: Object.fromEntries(Object.entries(productTypes).map(([id, config]) => [id, config.label || config.title])),
      profile: Object.fromEntries(Object.entries(profiles).map(([id, profile]) => [id, profile.label])),
      aesthetic: Object.fromEntries(Object.entries(aesthetics).map(([id, aesthetic]) => [id, aesthetic.label])),
      component: { ...SHOP_COMPONENTS, fossil: "Fossil" },
    };

    const groups = [...panel.querySelectorAll("[data-shop-filter]")].map((fieldset) => {
      const name = fieldset.dataset.shopFilter;
      const labels = groupLabels[name];
      const isComponent = name === "component";
      const shown = new Set(cards.flatMap((card) => card.facets[name]));
      if (isComponent) {
        for (const value of Object.keys(SHOP_COMPONENTS)) shown.add(value);
        shown.delete("fossil");
      }
      const values = [...new Set([...Object.keys(labels), ...shown])];
      return {
        name,
        labels,
        values,
        shown,
        isComponent,
        fieldset,
        options: fieldset.querySelector(".filter-options"),
        selected: new Set(),
      };
    });
    const profileGroup = groups.find((group) => group.name === "profile");
    for (const option of sort.options) {
      if (option.value.startsWith("profile-")) option.hidden = profileGroup.shown.size < 2;
    }

    function renderFilterOptions(group) {
      const visibleValues = group.values.filter((value) => group.shown.has(value) || group.selected.has(value));
      group.fieldset.hidden = visibleValues.length === 0;
      group.options.replaceChildren(...visibleValues.map((value) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.filterValue = value;
        button.textContent = group.labels[value] || value;
        if (group.isComponent && value === "fossil") button.textContent = "Remove Fossil filter";
        button.setAttribute("aria-pressed", String(group.selected.has(value)));
        return button;
      }));
    }

    function updateShopUrl() {
      const params = new URLSearchParams(location.search);
      params.delete("availability");
      for (const group of groups) {
        const values = group.values.filter((value) => group.selected.has(value));
        values.length ? params.set(group.name, values.join(",")) : params.delete(group.name);
      }
      const query = search.value.trim();
      query ? params.set("q", query) : params.delete("q");
      sort.value === "default" ? params.delete("sort") : params.set("sort", sort.value);
      const serialized = params.toString();
      history.replaceState(history.state, "", `${location.pathname}${serialized ? `?${serialized}` : ""}${location.hash}`);
    }

    function sortProducts() {
      const [field, direction] = sort.value.split("-");
      const sorted = [...cards];
      if (field === "profile" || field === "price") {
        sorted.sort((a, b) => {
          const first = a[field];
          const second = b[field];
          if (first === second) return a.index - b.index;
          if (first === null || first === -1) return 1;
          if (second === null || second === -1) return -1;
          return direction === "ascending" ? first - second : second - first;
        });
      }
      grid.append(...sorted.map(({ card }) => card));
    }

    function updateScrollTopButton() {
      scrollTopButton.hidden = panel.getBoundingClientRect().bottom > 0;
    }

    function updateProducts() {
      const activeGroups = groups.filter((group) => group.selected.size > 0);
      const terms = searchable(search.value.trim()).split(/\s+/).filter(Boolean);
      let visibleCount = 0;

      for (const entry of cards) {
        const matchesFilters = activeGroups.every(({ name, selected }) =>
          entry.facets[name].some((value) => selected.has(value)),
        );
        const matchesSearch = terms.every((term) => entry.searchText.includes(term));
        entry.card.hidden = !matchesFilters || !matchesSearch;
        if (!entry.card.hidden) visibleCount += 1;
      }

      clearSearch.hidden = search.value === "";
      clear.hidden = activeGroups.length === 0 && terms.length === 0;
      empty.hidden = visibleCount !== 0;
      const noun = cards.length === 1 ? "piece" : "pieces";
      status.textContent = clear.hidden
        ? `Showing all ${cards.length} ${noun}.`
        : `Showing ${visibleCount} of ${cards.length} ${noun}.`;
      updateScrollTopButton();
    }

    function restoreShopState() {
      const params = new URLSearchParams(location.search);
      for (const group of groups) {
        const values = params.getAll(group.name).flatMap((value) => value.split(",").map((part) => part.trim()));
        group.selected = new Set(values.filter((value) => group.values.includes(value)));
        renderFilterOptions(group);
      }
      search.value = params.get("q") || "";
      const requestedSort = params.get("sort");
      sort.value = [...sort.options].some((option) => option.value === requestedSort && !option.hidden)
        ? requestedSort
        : "default";
      if (params.has("availability") || requestedSort === "made-to-order") updateShopUrl();
      sortProducts();
      updateProducts();
    }

    for (const group of groups) {
      group.options.addEventListener("click", (event) => {
        const button = event.target.closest("[data-filter-value]");
        if (!button) return;

        const { filterValue } = button.dataset;
        if (group.selected.has(filterValue)) {
          group.selected.delete(filterValue);
        } else {
          group.selected.add(filterValue);
        }
        if (!group.shown.has(filterValue)) {
          renderFilterOptions(group);
          (group.options.querySelector("button") || search).focus({ preventScroll: true });
        } else {
          button.setAttribute("aria-pressed", String(group.selected.has(filterValue)));
        }
        updateShopUrl();
        updateProducts();
      });
    }

    clear.addEventListener("click", () => {
      search.value = "";
      for (const group of groups) {
        group.selected.clear();
        renderFilterOptions(group);
      }
      updateShopUrl();
      updateProducts();
      search.focus();
    });

    search.addEventListener("input", () => {
      updateShopUrl();
      updateProducts();
    });
    clearSearch.addEventListener("click", () => {
      search.value = "";
      search.focus();
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    sort.addEventListener("change", () => {
      sortProducts();
      updateShopUrl();
    });

    scrollTopButton.addEventListener("click", () => {
      document.querySelector(".page-hero--shop h1")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
    window.addEventListener("scroll", updateScrollTopButton, { passive: true });
    window.addEventListener("resize", updateScrollTopButton);
    window.addEventListener("popstate", restoreShopState);
    restoreShopState();
  }

  function priceDeltaLabel(amount) {
    const value = Number(amount || 0);
    if (!value) return "Included";
    return value < 0 ? money.format(value) : `+${money.format(value)}`;
  }

  function addOnPriceLabel(amount) {
    const value = Number(amount || 0);
    if (!value) return "$0";
    return value < 0 ? money.format(value) : `+${money.format(value)}`;
  }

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
    document.title = `${product.name} | Gloamweald`;
    const description = document.querySelector('meta[name="description"]');
    if (description) {
      description.setAttribute("content", product.description || `${product.name} by Gloamweald.`);
    }
    const image = product.images?.[0]?.src;
    if (image) {
      let ogImage = document.querySelector('meta[property="og:image"]');
      if (!ogImage) {
        ogImage = document.createElement("meta");
        ogImage.setAttribute("property", "og:image");
        document.head.append(ogImage);
      }
      ogImage.setAttribute("content", image);
    }
  }

  function selectedProductImages(product, pendantId) {
    const option = pendantId ? catalog.findPendantOption?.(product, pendantId) : null;
    return option?.images ?? product?.images ?? [];
  }

  function renderProductPageGallery(product, images = product.images || []) {

    if (!images.length) {
      return `
        <div class="product-page-gallery product-page-gallery--placeholder">
          <div class="product-visual product-visual--${escapeHtml(product.visual || "classic")}">
            <span>Photography coming soon</span>
            <i aria-hidden="true"></i>
          </div>
        </div>
      `;
    }

    const slides = images
      .map(
        (image, index) => `
          <button
            class="product-photo"
            type="button"
            data-lightbox-open="${escapeHtml(product.id)}"
            data-image-index="${index}"
            aria-label="Open image ${index + 1} of ${images.length} for ${escapeHtml(product.name)} full-screen"
          >
            <img
              src="${escapeHtml(image.src)}"
              alt="${escapeHtml(image.alt)}"
              ${index === 0 ? "" : 'loading="lazy"'}
            />
          </button>
        `,
      )
      .join("");
    const controls =
      images.length > 1
        ? `
          <button class="gallery-arrow gallery-arrow--previous" type="button" data-gallery-nav="-1" aria-label="Previous ${escapeHtml(product.name)} photograph" disabled><span aria-hidden="true">&lsaquo;</span></button>
          <button class="gallery-arrow gallery-arrow--next" type="button" data-gallery-nav="1" aria-label="Next ${escapeHtml(product.name)} photograph"><span aria-hidden="true">&rsaquo;</span></button>
        `
        : "";

    return `
      <div class="product-page-gallery product-visual product-visual--photo">
        <div class="product-gallery" tabindex="0" data-product-gallery aria-label="${escapeHtml(product.name)} product photographs">
          ${slides}
        </div>
        ${controls}
      </div>
    `;
  }

  function productProfileLabel(product) {
    return catalog.productProfiles?.[product.profile]?.label || "";
  }

  function productAestheticList(product) {
    const defaultPendant = catalog.pendantOptionsForProduct?.(product).find((option) => option.isDefault);
    return [...new Set([
      ...(product.aesthetics || []),
      ...(product.pendantAesthetics?.[defaultPendant?.id] || []),
    ])];
  }

  function renderProductSpecs(product, context = "card") {
    const measurements = product.specifications || {};
    const width = measurements.finishedWidthMm ? `${measurements.finishedWidthMm} mm` : "";
    const approximate = (value) => measurements.approximateDimensions && value ? `Approximately ${value}` : value;
    let specs;

    if (context === "shop") {
      const aesthetics = productAestheticList(product)
        .map((id) => catalog.productAesthetics?.[id]?.label || id)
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
        measurements.finishedThicknessMm ? `${measurements.finishedThicknessMm} mm thick` : "",
      ].filter(Boolean).join(" × ");
      specs = [
        ["Material", product.material],
        ["Clasp", product.clasp],
        ["Finished length", measurements.advertisedLengthCm ? `${measurements.advertisedLengthCm} cm` : ""],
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

  function renderRelatedWeights(product) {
    if (!product.productFamily || !productProfileLabel(product)) return "";

    const profileOrder = Object.keys(catalog.productProfiles);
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

  function productLoreSection(product) {
    if (!productHasLore(product)) return "";
    const accent = loreCssValue(product.loreAccent);
    const glow = loreCssValue(product.loreGlow);
    const accentPale = loreCssValue(product.loreAccentPale);
    const style = [
      accent ? `--lore-accent: ${accent}` : "",
      glow ? `--lore-glow: ${glow}` : "",
      accentPale ? `--lore-accent-pale: ${accentPale}` : "",
    ].filter(Boolean).join("; ");

    return `
      <section
        class="product-page-lore"
        id="lore"
        tabindex="-1"
        aria-labelledby="product-page-lore-title"
        ${style ? `style="${escapeHtml(style)}"` : ""}
      >
        <p class="eyebrow">From the Gloamweald</p>
        <h2 id="product-page-lore-title">Lore</h2>
        <div class="product-page-lore__copy">${loreTextHtml(product.lore)}</div>
      </section>
    `;
  }

  function productLoreTeaser(product) {
    if (!productHasLore(product)) return "";

    return `
      <aside class="product-lore-teaser" aria-labelledby="product-lore-teaser-title">
        <p class="eyebrow">From the Gloamweald</p>
        <h2 id="product-lore-teaser-title">A story lives with this piece.</h2>
        <div class="product-lore-teaser__actions">
          <a
            class="lore-button lore-button--inline"
            href="${escapeHtml(productPageAnchor("lore"))}"
            data-product-lore-jump
            aria-label="Jump to lore for ${escapeHtml(product.name)}"
          >
            <span class="lore-button__label" aria-hidden="true">~ LORE ~</span>
          </a>
          <a class="quiet-button" href="weald.html">More about the Gloamweald</a>
        </div>
      </aside>
    `;
  }

  function productPageAnchor(id) {
    const url = new URL(location.href);
    url.hash = id;
    return url.href;
  }

  function measuringGuideHtml(product) {
    if (product.type !== "bracelets") return "";

    return `
      <details class="measuring-guide">
        <summary aria-expanded="false">How do I choose my bracelet length?</summary>
        <div>
          <h4>How to choose your bracelet length</h4>
          <p>If you do not already own a bracelet to measure:</p>
          <ol>
            <li>Wrap a flexible measuring tape around your wrist where you want the bracelet to sit.</li>
            <li>Keep the tape against your skin without pulling it tight.</li>
            <li>Record your wrist measurement, then add:</li>
          </ol>
          <ul>
            <li><strong>1-1.5 cm</strong> for a close fit</li>
            <li><strong>1.5-2 cm</strong> for a comfortable fit</li>
            <li><strong>2-2.5 cm</strong> for a loose fit</li>
          </ul>
          <p>For example, if your wrist measures 17 cm, choose approximately 18.5-19 cm for a comfortable fit.</p>
          <p>No measuring tape? Wrap a piece of string around your wrist, mark where the ends meet, then measure the string against a ruler.</p>
          <p>Wider or heavier bracelets can feel tighter than finer chains, so choose the larger option if you are between sizes. An extender can add more adjustment points for fit.</p>
        </div>
      </details>
    `;
  }

  function renderLengthSelector(product) {
    const config = product.customisation?.length;
    if (!config?.enabled) return "";

    const options = catalog.lengthOptionsForProduct?.(product) || config.options || [];
    if (!options.length) return "";

    const descriptionId = `length-help-${escapeHtml(product.id)}`;
    const label = config.label || (product.type === "necklaces" ? "Finished necklace length" : "Finished bracelet length");
    const requiredMark = config.required ? " *" : "";
    const helper =
      config.helperText ||
      (product.type === "wallet-chains"
        ? "Choose the complete end-to-end length, including attachment hardware."
        : "Choose the completed end-to-end length of the bracelet, including the clasp.");

    const isDefault = (option) => String(option.value) === String(config.defaultValue);
    const useSelect = config.inputType === "select" || options.length > 8;
    const optionPrice = (option) => Number.isFinite(option.retailPrice)
      ? money.format(option.retailPrice)
      : priceDeltaLabel(option.priceDelta);
    const control =
      useSelect
        ? `
          <label class="custom-select">
            <span class="visually-hidden">${escapeHtml(label)}</span>
            <select name="length" ${config.required ? "required" : ""} aria-describedby="${descriptionId}">
              ${config.defaultValue == null ? '<option value="">Choose a length</option>' : ""}
              ${options
                .map(
                  (option) => `
                    <option value="${escapeHtml(option.value)}" ${isDefault(option) ? "selected" : ""}>
                      ${escapeHtml(option.label)}${Number.isFinite(option.retailPrice) || option.priceDelta ? ` - ${escapeHtml(optionPrice(option))}` : ""}
                    </option>
                  `,
                )
                .join("")}
            </select>
          </label>
        `
        : `
          <div class="size-options">
            ${options
              .map(
                (option) => `
                  <label class="size-option">
                    <input type="radio" name="length" value="${escapeHtml(option.value)}" ${isDefault(option) ? "checked" : ""} ${config.required ? "required" : ""} aria-describedby="${descriptionId}" />
                    <span>${escapeHtml(option.label)}</span>
                    <small>${escapeHtml(optionPrice(option))}</small>
                  </label>
                `,
              )
              .join("")}
          </div>
        `;

    return `
      <fieldset class="customisation-field customisation-field--length">
        <legend>${escapeHtml(label)}${requiredMark}</legend>
        <p id="${descriptionId}">${escapeHtml(helper)}</p>
        ${control}
        ${config.toleranceNote ? `<p class="field-note">${escapeHtml(config.toleranceNote)}</p>` : ""}
        ${product.provisionalLength ? `<p class="field-note">Available lengths are provisional.</p>` : ""}
        ${config.customOrder ? `<p><a href="contact.html">Request a custom length</a></p>` : ""}
        ${measuringGuideHtml(product)}
      </fieldset>
    `;
  }

  function renderClaspSelector(product) {
    const config = product.customisation?.clasp;
    if (!config?.enabled) return "";

    const options = catalog.claspOptionsForProduct?.(product) || [];
    if (options.length < 2) return "";

    return `
      <fieldset class="customisation-field customisation-field--clasp">
        <legend>Choose your clasp</legend>
        <p>Keep the included clasp or choose another compatible style.</p>
        <div class="clasp-options">
          ${options
            .map((option, index) => {
              const image = option.image
                ? `<img src="${escapeHtml(option.image)}" alt="${escapeHtml(option.label || option.name)}" loading="lazy" />`
                : `<span class="clasp-placeholder" aria-hidden="true">?</span>`;
              return `
                <label class="clasp-option">
                  <input type="radio" name="clasp" value="${escapeHtml(option.id)}" ${index === 0 ? "checked" : ""} />
                  <span class="clasp-option__image">${image}</span>
                  <span class="clasp-option__name">${escapeHtml(option.label || option.name)}</span>
                  ${option.provisional ? '<span class="clasp-option__meta">Provisional option</span>' : ""}
                  <span class="clasp-option__price">${escapeHtml(option.isIncluded && !option.priceDelta ? "Included" : addOnPriceLabel(option.priceDelta))}</span>
                </label>
              `;
            })
            .join("")}
        </div>
      </fieldset>
    `;
  }

  function renderPendantSelector(product) {
    const config = product.customisation?.pendant;
    if (!config?.enabled) return "";

    const options = catalog.pendantOptionsForProduct?.(product) || [];
    if (!options.length) return "";

    return `
      <fieldset class="customisation-field customisation-field--pendant">
        <legend>Choose your pendant</legend>
        <p>The default pendant is selected. Choose no pendant if you prefer the chain without it.</p>
        <div class="size-options">
          ${options
            .map(
              (option, index) => `
                <label class="size-option">
                  <input type="radio" name="pendant" value="${escapeHtml(option.id)}" ${index === 0 ? "checked" : ""} />
                  <span>${escapeHtml(option.label || option.name)}</span>
                  <small>${escapeHtml(option.isDefault ? "Default" : addOnPriceLabel(option.priceDelta))}</small>
                </label>
              `,
            )
            .join("")}
        </div>
      </fieldset>
    `;
  }

  function renderExtenderSelector(product) {
    const config = product.customisation?.extender;
    if (!config?.enabled) return "";

    const options = catalog.extenderOptionsForProduct?.(product) || [];
    if (!options.length) return "";

    return `
      <fieldset class="customisation-field customisation-field--extender" data-extender-field>
        <legend>Add an extender</legend>
        <p>Extenders are permanently attached. They add adjustable wearing length beyond the selected finished length.</p>
        ${config.helperText ? `<p>${escapeHtml(config.helperText)}</p>` : ""}
        <label class="custom-select">
          <span class="visually-hidden">Extender length</span>
          <select name="extender" data-extender-control>
            <option value="no">No extender</option>
            ${options
              .map(
                (option) => `
                  <option value="${escapeHtml(option.value)}">
                    ${escapeHtml(option.name || `${option.label} extender`)} - ${escapeHtml(addOnPriceLabel(option.priceDelta))}
                  </option>
                `,
              )
              .join("")}
          </select>
        </label>
        ${options.some((option) => option.image || option.images?.length || option.material || option.dimensions || option.description)
          ? '<div class="extender-option-details" data-extender-details hidden></div>'
          : ""}
        <p class="field-note" data-wearing-length role="status"></p>
        <p class="field-note" data-extender-note></p>
      </fieldset>
    `;
  }

  function productCanBePurchased(product) {
    if (catalog.canPurchaseProduct) return catalog.canPurchaseProduct(product);
    return Boolean(product?.orderable && productPrice(product) !== null &&
      ((!product.placeholderPrice && product.publication !== "test") || catalog.previewCheckout === true));
  }

  function renderCustomisationFields(product) {
    return `
      ${renderLengthSelector(product)}
      ${renderClaspSelector(product)}
      ${renderPendantSelector(product)}
      ${renderExtenderSelector(product)}
    `;
  }

  function renderInquiryPanel(product) {
    if (product.publication === "test") {
      return '<p class="field-note">This test product is available to configure. Purchasing is disabled.</p>';
    }

    return `
      <div class="product-purchase-panel product-purchase-panel--inquiry">
        <p>${escapeHtml(product.placeholderPrice ? "Online ordering will open once pricing is confirmed." : product.status || "This piece is not currently available to order.")}</p>
        ${contactPageLink("Send an inquiry", "button button--solid")}
      </div>
    `;
  }

  function renderCustomisationForm(product) {
    const purchasable = productCanBePurchased(product);
    const showPrice = purchasable || ((product.placeholderPrice || product.publication === "test") && product.orderable && productPrice(product) !== null);
    const customisationFields = renderCustomisationFields(product);
    const hasCustomisationFields = customisationFields.trim().length > 0;
    const note = product.customisation?.hardwareNote
      ? `<p class="field-note">${escapeHtml(product.customisation.hardwareNote)}</p>`
      : "";

    if (!showPrice && !hasCustomisationFields) {
      return renderInquiryPanel(product);
    }

    return `
      <form class="product-purchase-form${purchasable ? "" : " product-purchase-form--preview"}" data-product-form ${purchasable ? "" : "data-product-preview-form"} data-product-id="${escapeHtml(product.id)}">
        ${customisationFields}
        ${note}
        ${showPrice ? `
          <section class="price-summary" aria-live="polite" data-price-summary></section>
          <p class="form-error" data-product-form-error role="alert"></p>
        ` : ""}
        ${purchasable ? `
          <div class="product-page-actions">
            <button class="button button--solid" type="submit" data-product-add-button>Add to cart</button>
            ${contactPageLink("Ask a question")}
          </div>
        ` : renderInquiryPanel(product)}
      </form>
    `;
  }

  function productPageSelections(form) {
    const data = new FormData(form);
    return {
      length: data.get("length") || "",
      clasp: data.get("clasp") || "",
      pendant: data.get("pendant") || "",
      extender: data.get("extender") || "no",
    };
  }

  function setFormControlValue(form, name, value) {
    if (value === undefined || value === null || value === "") return;

    const controls = Array.from(form.querySelectorAll(`[name="${name}"]`));
    if (!controls.length) return;

    if (controls.length === 1 && controls[0].tagName === "SELECT") {
      const control = controls[0];
      if (Array.from(control.options).some((option) => option.value === String(value))) {
        control.value = String(value);
      }
      return;
    }

    const matching = controls.find((control) => control.value === String(value));
    if (matching && "checked" in matching) {
      matching.checked = true;
    } else if (controls.length === 1 && controls[0].type !== "radio") {
      controls[0].value = String(value);
    }
  }

  function extenderControlValue(product, value) {
    if (value === undefined || value === null || value === "") return "";
    const raw = String(value);
    if (raw === "yes" || raw === "true" || raw === "1") {
      const options = catalog.extenderOptionsForProduct?.(product) || [];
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

    setFormControlValue(form, "length", params.get("length") || savedSelections.length?.value);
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

    const option = catalog.findPendantOption?.(product, pendantId);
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

    const selections = productPageSelections(form);
    updatePendantGallery(product, selections.pendant);
    updateExtenderSelection(form, product, selections);
    const addButton = form.querySelector("[data-product-add-button]");
    const error = form.querySelector("[data-product-form-error]");
    const summary = form.querySelector("[data-price-summary]");
    const wearingLength = form.querySelector("[data-wearing-length]");

    if (!summary) return;

    const heading = product.publication === "test" ? "Test price" : product.placeholderPrice ? "Preview price" : "Price";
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
        const finishedLength = configuration.length?.build?.finishedCm ?? configuration.length?.value;
        const extendedLength = Number(finishedLength) + Number(configuration.extender?.lengthCm);
        wearingLength.textContent = configuration.extender?.selected && Number.isFinite(extendedLength)
          ? `Wearing length with the extender is approximately ${Number(finishedLength).toLocaleString("en-AU", { maximumFractionDigits: 1 })}–${extendedLength.toLocaleString("en-AU", { maximumFractionDigits: 1 })} cm, depending on the usable attachment points.`
          : "";
      }
      summary.innerHTML = `
          <h3>${heading}</h3>
          <dl>
            <div><dt>${escapeHtml(configuration.length?.retailPrice !== undefined
              ? `${product.name} · ${configuration.length.label}`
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
    const product = productBySlug(slug) || catalog.publishedProductForLegacySlug?.(slug);
    if (!product) {
      const archived = catalog.archivedProductBySlug?.(slug);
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
        <div class="product-page-layout${productHasLore(product) ? " product-page-layout--has-lore" : ""}">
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
              ${productLoreTeaser(product)}
              ${renderCustomisationForm(product)}
            </div>
          </div>
        </div>
        <div class="product-page-actions product-page__return">
          <a class="button button--solid" href="${escapeHtml(shopUrl)}">Return to shop</a>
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

  function openAddToCartDialog(line, product, opener, action = "added") {
    const dialog = document.querySelector("#add-to-cart-dialog");
    const body = dialog?.querySelector("[data-cart-confirm-body]");
    const title = dialog?.querySelector("#cart-confirmation-title");
    if (!dialog || !body) return;

    const image = selectedProductImages(product, line.selections.pendant?.id)[0];
    cartConfirmState.opener = opener || null;
    cartConfirmState.product = product;
    if (title) title.textContent = action === "updated" ? "Updated your cart" : "Added to your cart";

    body.innerHTML = `
      <div class="cart-confirmation-item">
        ${
          image
            ? `<img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt)}" />`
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

  function renderProductTypePage() {
    const root = document.querySelector("[data-product-type-page]");
    if (!root) return;

    const params = new URLSearchParams(location.search);
    const pathParts = location.pathname.split("/").filter(Boolean);
    const typeIndex = pathParts.indexOf("types");
    const type = params.get("type") || (typeIndex >= 0 ? decodeURIComponent(pathParts[typeIndex + 1] || "") : "");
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

    document.title = `${config.title} | Gloamweald`;
    root.innerHTML = `
      <header class="page-hero page-hero--shop">
        <p class="eyebrow">By type</p>
        <h1>${escapeHtml(config.title)}</h1>
        <p>${escapeHtml(config.description)}</p>
      </header>
      <section class="section shop-section">
        <details class="type-buying-guide">
          <summary>${escapeHtml(config.buyingGuideTitle || "Sizing & customisation guide")}</summary>
          <ul>
            ${(config.buyingGuide || []).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
          </ul>
        </details>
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
    initialiseProductGalleries();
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

  window.GloamwealdCart = {
    cartLineItems,
    cartSubtotal,
    clearCart,
    escapeHtml,
    money,
    moneyValue,
    productById,
    productPrice,
    productUrl,
    selectedProductImages,
    readCart,
    removeCartItem,
    updateCartCount,
    updateCartItem,
    writeCart,
    addConfiguredToCart,
    CONTACT_EMAIL,
  };

  installCartLink();
  installAddToCartDialog();
  renderProductGrids();
  renderProductPage();
  renderProductTypePage();
  initialiseProductGalleries();
  initialiseLightbox();
  initialiseLoreDialog();
  initialiseShopFilters();
  updateCartCount();
  restoreCatalogueScrollWhenReady();

  document.addEventListener("click", (event) => {
    const productLink = event.target.closest("[data-product-link]");
    if (productLink) {
      saveCatalogueReturnState();
      return;
    }

    const productLoreJump = event.target.closest("[data-product-lore-jump]");
    if (productLoreJump) {
      event.preventDefault();
      scrollToProductLore();
      return;
    }

    if (event.target.closest("[data-lore-card-link]")) {
      return;
    }

    const loreButton = event.target.closest("[data-lore-open]");
    if (loreButton) {
      openLore(loreButton.dataset.loreOpen, loreButton);
      return;
    }

    const changeButton = event.target.closest("[data-cart-change]");
    if (changeButton) {
      const cartKey = changeButton.dataset.cartChange;
      const delta = Number(changeButton.dataset.cartDelta);
      const item = readCart().find((cartItem) => (cartItem.key || cartItem.id) === cartKey);
      if (item) updateCartItem(cartKey, item.quantity + delta);
      return;
    }

    const removeButton = event.target.closest("[data-cart-remove]");
    if (removeButton) {
      removeCartItem(removeButton.dataset.cartRemove);
      return;
    }

    const galleryButton = event.target.closest("[data-gallery-nav]");
    if (galleryButton) {
      const gallery = galleryButton
        .closest(".product-visual")
        ?.querySelector("[data-product-gallery]");
      gallery?.removeAttribute("data-shop-photo-at-start");
      gallery?.scrollBy({
        left: Number(galleryButton.dataset.galleryNav) * gallery.clientWidth,
        behavior: "smooth",
      });
      return;
    }

    const imageButton = event.target.closest("[data-lightbox-open]");
    if (imageButton) {
      openLightbox(
        imageButton.dataset.lightboxOpen,
        Number(imageButton.dataset.imageIndex),
        imageButton.closest("[data-product-page-gallery]")?.dataset.pendantGallery,
      );
      return;
    }

    const lightboxButton = event.target.closest("[data-lightbox-nav]");
    if (lightboxButton) {
      moveLightbox(Number(lightboxButton.dataset.lightboxNav));
      return;
    }

    const loreZoomButton = event.target.closest("[data-lore-zoom]");
    if (loreZoomButton) {
      adjustLoreScale(Number(loreZoomButton.dataset.loreZoom) * LORE_SCALE_STEP);
      return;
    }

    if (event.target.closest("[data-lightbox-close]")) {
      closeLightbox();
      return;
    }

    if (event.target.closest("[data-lore-close]")) {
      closeLore();
      return;
    }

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

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || (event.key !== "Enter" && event.key !== " ")) return;

    const loreTrigger = event.target.closest('[data-lore-open][role="button"]');
    if (!loreTrigger) return;

    const nestedInteractive = event.target.closest("a, button, input, select, textarea, summary");
    if (nestedInteractive && nestedInteractive !== loreTrigger) return;

    event.preventDefault();
    openLore(loreTrigger.dataset.loreOpen, loreTrigger);
  });

  document.addEventListener("change", (event) => {
    const form = event.target.closest("[data-product-form]");
    if (form) updateProductPurchaseForm(form);
  });

  document.addEventListener(
    "toggle",
    (event) => {
      if (event.target.matches(".measuring-guide, .type-buying-guide")) {
        event.target.querySelector("summary")?.setAttribute("aria-expanded", String(event.target.open));
      }
    },
    true,
  );

  document.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-product-form]");
    if (!form) return;

    event.preventDefault();
    const product = productById(form.dataset.productId);
    const error = form.querySelector("[data-product-form-error]");
    const addButton = form.querySelector("[data-product-add-button]");
    if (!product) return;

    if (!productCanBePurchased(product)) {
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
      });
      addConfiguredToCart(line, editCartKey);
      updateProductPurchaseForm(form);
      openAddToCartDialog(line, product, addButton, editCartKey ? "updated" : "added");
    } catch (validationError) {
      if (error) error.textContent = validationError.message;
      updateProductPurchaseForm(form);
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
})();
