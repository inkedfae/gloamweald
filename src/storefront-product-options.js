import * as catalog from "./product-catalog.js";
import { addOnPriceLabel, allowPlaceholderPrice, escapeHtml, money, priceDeltaLabel, productTypeUrl } from "./storefront-links.js";

const productPrice = catalog.productPriceAmount;

function contactPageLink(label, className = "quiet-button") {
  return `<a class="${className}" href="contact.html" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
}

function measuringGuideHtml(product) {
  if (product.type !== "bracelets") {
    return catalog.PRODUCT_TYPE_CONFIG[product.type]?.buyingGuide?.length
      ? `<p class="field-note"><a href="${escapeHtml(productTypeUrl(product.type))}#sizing-guide">Sizing guide</a></p>`
      : "";
  }

  return `
    <details class="measuring-guide">
      <summary>How do I choose my bracelet length?</summary>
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
        <p>Wider or heavier bracelets can feel tighter than finer chains, so choose the larger option if you are between sizes.</p>
      </div>
    </details>
  `;
}

function renderLengthSelector(product) {
  const config = product.customisation?.length;
  if (!config?.enabled) return "";

  const options = catalog.lengthOptionsForProduct(product);
  if (!options.length) return "";

  const descriptionId = `length-help-${escapeHtml(product.id)}`;
  const customId = `custom-length-${escapeHtml(product.id)}`;
  const label = config.label || "Finished length";
  const requiredMark = config.required ? " *" : "";
  const helper = config.helperText || "Measure the finished piece end to end, including the clasp and standard hardware.";
  const presets = config.presetValues
    ? config.presetValues.map((value) => catalog.findLengthOption(product, value)).filter(Boolean)
    : options;
  const hasCustomLengths = options.length > presets.length;
  const isDefault = (option) => String(option.value) === String(config.defaultValue);
  const useSelect = !config.presetValues && (config.inputType === "select" || options.length > 8);
  const optionPrice = (option) => Number.isFinite(option.retailPrice)
    ? money.format(option.retailPrice)
    : priceDeltaLabel(option.priceDelta);
  const dropdownOption = (option) => `
    <option value="${escapeHtml(option.value)}" ${isDefault(option) ? "selected" : ""}>
      ${escapeHtml(option.label)}${Number.isFinite(option.retailPrice) || option.priceDelta ? ` - ${escapeHtml(optionPrice(option))}` : ""}
    </option>
  `;
  const control =
    useSelect
      ? `
        <label class="custom-select">
          <span class="visually-hidden">${escapeHtml(label)}</span>
          <select name="length" ${config.required ? "required" : ""} aria-describedby="${descriptionId}">
            ${config.defaultValue == null ? '<option value="">Choose a length</option>' : ""}
            ${options.map(dropdownOption).join("")}
          </select>
        </label>
      `
      : `
        <div class="size-options">
          ${presets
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
          ${hasCustomLengths ? `
            <label class="size-option size-option--custom">
              <input type="radio" name="length" value="custom" aria-controls="${customId}" aria-describedby="${descriptionId}" />
              <span>Custom length</span>
            </label>
          ` : ""}
        </div>
      `;
  const customDropdown = hasCustomLengths ? `
    <div id="${customId}" data-custom-length-field hidden>
      <label class="custom-select custom-select--length">
        <span class="visually-hidden">Choose a custom length</span>
        <select name="customLength" aria-describedby="${descriptionId}" disabled>
          ${[...options].sort((a, b) => a.value - b.value).map(dropdownOption).join("")}
        </select>
      </label>
    </div>
  ` : "";

  return `
    <fieldset class="customisation-field customisation-field--length">
      <legend>${escapeHtml(label)}${requiredMark}</legend>
      <p id="${descriptionId}">${escapeHtml(helper)}</p>
      ${control}
      ${customDropdown}
      ${Object.keys(product.repeatSizing?.estimatedLengthsByClasp ?? {}).length
        ? '<p class="field-note">The length choices use the included clasp. When a clasp has an estimate, it appears in the price summary.</p>' : ""}
      ${product.sizingNote ? `<p class="field-note">${escapeHtml(product.sizingNote)}</p>` : ""}
      ${config.toleranceNote ? `<p class="field-note">${escapeHtml(config.toleranceNote)}</p>` : ""}
      ${product.provisionalLength ? `<p class="field-note">Available lengths are provisional.</p>` : ""}
      <p class="field-note">Need a length outside the available options? <a href="contact.html">Contact Gloamweald</a>.</p>
      ${measuringGuideHtml(product)}
    </fieldset>
  `;
}

function renderClaspSelector(options, note) {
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
                ${option.needsLengthMeasurement ? '<span class="clasp-option__meta">Finished length to confirm</span>' : ""}
                <span class="clasp-option__price">${escapeHtml(option.isIncluded && !option.priceDelta ? "Included" : addOnPriceLabel(option.priceDelta))}</span>
              </label>
            `;
          })
          .join("")}
      </div>
      ${note ? `<p class="field-note">${escapeHtml(note)}</p>` : ""}
    </fieldset>
  `;
}

function renderPendantSelector(product) {
  const config = product.customisation?.pendant;
  if (!config?.enabled) return "";

  const options = catalog.pendantOptionsForProduct(product);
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

  const options = catalog.extenderOptionsForProduct(product);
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

function renderInquiryPanel(product) {
  return `
    <div class="product-purchase-panel product-purchase-panel--inquiry">
      <p>${escapeHtml(product.placeholderPrice ? "Online ordering will open once pricing is confirmed." : product.status || "This piece is not currently available to order.")}</p>
      ${contactPageLink("Send an inquiry", "button button--solid")}
    </div>
  `;
}

export function renderCustomisationForm(product) {
  const purchasable = catalog.canPurchaseProduct(product, { allowPlaceholderPrice });
  const showPrice = purchasable || (product.placeholderPrice && product.orderable && productPrice(product) !== null);
  const claspOptions = catalog.claspOptionsForProduct(product);
  const claspNote = claspOptions.length > 1 ? product.claspNote : "";
  const customisationFields = `
    ${renderLengthSelector(product)}
    ${renderClaspSelector(claspOptions, claspNote)}
    ${renderPendantSelector(product)}
    ${renderExtenderSelector(product)}
  `;
  const hasCustomisationFields = customisationFields.trim().length > 0;
  const note = !claspNote && product.customisation?.hardwareNote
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
          ${contactPageLink("Send an inquiry")}
          <button class="button button--solid" type="submit" data-product-add-button>Add to cart</button>
        </div>
      ` : renderInquiryPanel(product)}
    </form>
  `;
}
