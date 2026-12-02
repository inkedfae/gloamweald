import { assetUrl } from "./asset-paths.js";
import { findPendantOption, productById } from "./product-catalog.js";
import { escapeHtml } from "./storefront-links.js";
import { cardImageAttributes } from "./storefront-media.js";

export function renderCardGallery(product, context) {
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
              ${cardImageAttributes(image)}
              alt="${escapeHtml(image.alt)}"
              loading="lazy"
            />
            ${index === 0 && hoverPhoto
              ? `<span class="shop-photo-hover" aria-hidden="true">
                  <img ${cardImageAttributes(hoverPhoto)} alt="" loading="lazy" />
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
      class="product-visual"
      role="img"
      aria-label="Photography placeholder for ${escapeHtml(product.name)}"
    >
      <span>Photography coming soon</span>
      <i aria-hidden="true"></i>
    </div>
  `;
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

export function initialiseProductGalleries(root = document) {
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

const lightboxState = {
  images: [],
};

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
          <img src="${escapeHtml(assetUrl(image.src))}" alt="${escapeHtml(image.alt)}" />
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

function cleanupLightbox() {
  const { track } = lightboxElements();
  document.documentElement.classList.remove("lightbox-open");
  lightboxState.images = [];
  if (track) track.innerHTML = "";
}

export function initialiseLightbox() {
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

export function selectedProductImages(product, pendantId) {
  const option = pendantId ? findPendantOption(product, pendantId) : null;
  return option?.images ?? product?.images ?? [];
}

export function renderProductPageGallery(product, images = product.images || []) {

  if (!images.length) {
    return `
      <div class="product-page-gallery product-page-gallery--placeholder">
        <div class="product-visual">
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
            src="${escapeHtml(assetUrl(image.src))}"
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

document.addEventListener("click", (event) => {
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

  if (event.target.closest("[data-lightbox-close]")) {
    closeLightbox();
    return;
  }
});
