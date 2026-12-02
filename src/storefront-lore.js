import { productById, storiesById } from "./product-catalog.js";
import { productHasLore } from "./storefront-filters.js";
import { escapeHtml, productUrl } from "./storefront-links.js";

const LORE_MIN_SCALE = 0.85;
const LORE_MAX_SCALE = 1.45;
const LORE_SCALE_STEP = 0.08;

function loreTextHtml(lore) {
  return String(lore)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>")}</p>`)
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

const loreState = {
  opener: null,
  scale: 1,
  pinchStartDistance: null,
  pinchStartScale: 1,
  scrollX: 0,
  scrollY: 0,
};
let productLoreGlowTimer = null;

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

export function scrollToProductLore() {
  const target = document.querySelector("#lore");
  if (!target) return;

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  target.scrollIntoView({
    block: "start",
    behavior: prefersReducedMotion ? "auto" : "smooth",
  });
  triggerProductLoreGlow(target);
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

function openLore(productId, opener) {
  const story = opener?.hasAttribute("data-story-id") && storiesById.get(opener.dataset.storyId);
  const product = story ? { ...story, name: story.dialogTitle || story.title } : productById(productId);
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
  copy.innerHTML = product.loreHtml || loreTextHtml(product.lore);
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

export function initialiseLoreDialog() {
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

export function productLoreSection(product) {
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
      <div class="product-page-lore__copy">${product.loreHtml || loreTextHtml(product.lore)}</div>
      ${product.stories?.slice(1).map((story) => `<button type="button" class="quiet-button"
        data-lore-open="${escapeHtml(story.id)}" data-story-id="${escapeHtml(story.id)}">${escapeHtml(story.title)}</button>`).join("") || ""}
    </section>
  `;
}

document.addEventListener("click", (event) => {
  if (event.target.closest("[data-lore-card-link]")) {
    return;
  }

  const loreButton = event.target.closest("[data-lore-open]");
  if (loreButton) {
    openLore(loreButton.dataset.loreOpen, loreButton);
    return;
  }

  const loreZoomButton = event.target.closest("[data-lore-zoom]");
  if (loreZoomButton) {
    adjustLoreScale(Number(loreZoomButton.dataset.loreZoom) * LORE_SCALE_STEP);
    return;
  }

  if (event.target.closest("[data-lore-close]")) {
    closeLore();
    return;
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
