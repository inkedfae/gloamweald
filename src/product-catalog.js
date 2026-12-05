import { CURRENCY, toCents } from "./money.js";
import data from "./catalogue-data.js";

export { CURRENCY as CATALOG_CURRENCY };

export const CLASP_OPTIONS = Object.freeze(data.settings.clasps);

export const PRODUCT_TYPE_CONFIG = Object.freeze(data.settings.types);

export const PRODUCT_PROFILES = Object.freeze(data.settings.profiles);

export const PRODUCT_AESTHETICS = Object.freeze(data.settings.aesthetics);

export function createLengthOptions(ranges) {
  const options = [];
  ranges.forEach(({ from, to, step, priceDelta = 0 }) => {
    for (let value = from; value <= to + 0.0001; value += step) {
      const rounded = Math.round(value * 10) / 10;
      options.push({
        value: rounded,
        label: `${rounded.toLocaleString("en-AU", { maximumFractionDigits: 1 })} cm`,
        priceDelta,
      });
    }
  });
  return options;
}

export function necklaceAdjustmentOptions(advertisedLengthCm) {
  const base = Number(advertisedLengthCm);
  if (!Number.isFinite(base) || base <= 0) return [];

  return createLengthOptions([{ from: base - 5, to: base + 2, step: 1, priceDelta: 0 }]).map(
    (option) => {
      const difference = Math.round((option.value - base) * 10) / 10;
      const suffix =
        difference === 0
          ? "advertised length"
          : `${difference > 0 ? "+" : ""}${difference.toLocaleString("en-AU", {
              maximumFractionDigits: 1,
            })} cm`;

      return {
        ...option,
        label: `${option.label} (${suffix})`,
      };
    },
  );
}

export const WALLET_CHAIN_PENDANT_OPTIONS = Object.freeze(data.settings.pendants);

export const GLOAMWEALD_COLLECTIONS = Object.freeze(Object.fromEntries(data.collections.map((entry) => [entry.id, entry])));
export const storiesById = new Map(data.stories.map((story) => [story.id, story]));

export const PRODUCT_COMPONENTS = Object.freeze(data.settings.components);
const { products: presets, lengthHelp, defaultTolerance } = data.settings.presets;

function pricedLengths(preset, lengthPrices, defaultLengthCm, presetValues, overrides, repeatSizing) {
  return {
    enabled: true,
    required: true,
    label: preset.lengthLabel || "Finished length",
    customOrder: true,
    helperText: lengthHelp,
    toleranceNote: defaultTolerance,
    ...overrides,
    defaultValue: defaultLengthCm,
    presetValues,
    options: Object.entries(lengthPrices).map(([key, retailPrice]) => {
      const value = Number(key);
      const inches = repeatSizing ? undefined : preset.inches?.[value];
      const repeatCount = repeatSizing?.countsByLength[key];
      return {
        value, label: inches ? `${value} cm / ${inches}″` : `${value} cm`, retailPrice,
        ...(repeatCount !== undefined && { repeatCount }),
      };
    }),
  };
}

function presetLengths(preset) {
  if (!preset) return undefined;
  const { ranges, ...labels } = preset;
  return { enabled: true, required: true, mode: "standard", ...labels, options: createLengthOptions(ranges) };
}

function resolveClasp(alternatives, twoEnded, includedOptionId) {
  const alternativeEntries = Object.entries(alternatives ?? {});
  const optionOverrides = twoEnded
    ? { [includedOptionId]: { name: "Carabiner pair" } }
    : {};

  for (const [id, option] of alternativeEntries) {
    optionOverrides[id] = { supportsExtender: false, ...option };
  }

  return {
    enabled: true,
    required: false,
    includedOptionId,
    allowedOptionIds: [includedOptionId, ...alternativeEntries.map(([id]) => id)],
    optionOverrides,
  };
}

function removablePendant(includedOptionId, optionOverrides = {}) {
  return {
    enabled: true,
    required: true,
    includedOptionId,
    allowedOptionIds: [includedOptionId, "none"],
    optionOverrides,
  };
}

function resolveProduct({
  id,
  includedClaspId,
  alternativeClasps,
  pendantId,
  lengthPrices,
  defaultLengthCm,
  presetLengths: presetValues,
  placeholderPrice = false,
  price = { currency: CURRENCY },
  orderable = false,
  ...details
}) {
  const preset = presets[details.preset] || {};
  const isWalletChain = preset.pairedHardware === true;
  const defaultClasp = includedClaspId || preset.includedClaspId;
  const length = lengthPrices
    ? pricedLengths(preset, lengthPrices, defaultLengthCm, presetValues, details.customisation?.length, details.repeatSizing)
    : details.customisation?.length ?? (details.useStandardLengths ? presetLengths(preset.provisionalLength) : undefined);
  const provisionalLength = Boolean(details.useStandardLengths && !lengthPrices);
  const { finishedWidthMm, finishedThicknessMm } = details.specifications || {};
  let dimensions;
  if (lengthPrices || isWalletChain) {
    const lengthLabel = lengthPrices ? "Selected finished length" : "Custom finished length";
    const approximation = details.specifications?.approximateDimensions ? "approximately " : "";
    dimensions = finishedWidthMm && finishedThicknessMm
      ? `${lengthLabel} x ${approximation}${finishedWidthMm}mm x ${finishedThicknessMm}mm`
      : undefined;
  }
  let status = "Price to be confirmed";
  if (placeholderPrice === false && (lengthPrices || Number.isFinite(price?.amount))) {
    status = orderable ? "Available" : "Available by enquiry";
  }

  return {
    id,
    slug: id,
    legacySlugs: [],
    components: [],
    collection: null,
    price,
    placeholderPrice,
    description: "",
    material: preset.material,
    constructionStyle: preset.constructionStyle,
    clasp: defaultClasp ? (isWalletChain ? "Carabiner at each end" : CLASP_OPTIONS[defaultClasp]?.name) : undefined,
    dimensions,
    status,
    publication: "draft",
    orderable: details.publication === "published" && orderable,
    provisionalLength,
    images: [],
    ...details,
    customisation: {
      ...(preset.hardwareNote ? { hardwareNote: preset.hardwareNote } : {}),
      ...details.customisation,
      length,
      clasp: details.customisation?.clasp ?? (defaultClasp ? resolveClasp(
        alternativeClasps,
        isWalletChain,
        defaultClasp,
      ) : undefined),
      pendant: details.customisation?.pendant ?? (pendantId
        ? removablePendant(pendantId, { none: { images: [] } })
        : undefined),
      ...(details.type !== "bracelets" && {
        extender: details.customisation?.extender ?? (length?.enabled ? preset.extender : undefined),
      }),
    },
  };
}

const products = data.products.map((record) => {
  const product = resolveProduct(record);
  const stories = (record.storyIds || []).map((id) => storiesById.get(id)).filter(Boolean);
  const featured = stories.find((story) => story.id === record.primaryStoryId) || stories[0];
  if (!featured) return product;
  return { ...product, lore: featured.lore, loreAccent: featured.loreAccent, loreGlow: featured.loreGlow,
    loreAccentPale: featured.loreAccentPale, loreHtml: featured.loreHtml, stories: [featured, ...stories.filter((story) => story !== featured)] };
});

export const GLOAMWEALD_PRODUCTS = Object.freeze(
  products.filter((product) => product.publication === "published"),
);

export const GLOAMWEALD_ARCHIVED_PRODUCTS = Object.freeze([
  ...products.filter((product) => product.publication === "archived"),
]);

export function productById(id) {
  return GLOAMWEALD_PRODUCTS.find((product) => product.id === id) || null;
}

export function productBySlug(slug) {
  const value = String(slug || "").trim();
  return GLOAMWEALD_PRODUCTS.find((product) => productSlug(product) === value) || null;
}

export function archivedProductById(id) {
  return GLOAMWEALD_ARCHIVED_PRODUCTS.find((product) => product.id === id) || null;
}

export function isArchivedProductSlug(slug) {
  const value = String(slug || "").trim();
  return GLOAMWEALD_ARCHIVED_PRODUCTS.some((product) => productSlug(product) === value || product.legacySlugs?.includes(value));
}

export function publishedProductForLegacySlug(slug) {
  const value = String(slug || "").trim();
  return GLOAMWEALD_PRODUCTS.find((product) => product.legacySlugs?.includes(value)) || null;
}

export function productSlug(product) {
  return product?.slug || product?.id || "";
}

function retailLengthOptions(product) {
  return lengthOptionsForProduct(product).filter((option) => Object.hasOwn(option, "retailPrice"));
}

function validRetailPrice(amount) {
  return Number.isFinite(amount) && amount >= 0;
}

function productPriceRange(product) {
  const options = retailLengthOptions(product);
  if (options.length) {
    const amounts = options.map((option) => option.retailPrice);
    if (!amounts.every(validRetailPrice)) return null;
    return { min: Math.min(...amounts), max: Math.max(...amounts) };
  }

  const amount = product?.price?.amount;
  return Number.isFinite(amount) ? { min: amount, max: amount } : null;
}

export function productPriceAmount(product) {
  return productPriceRange(product)?.min ?? null;
}

export function configuredBaseAmount(product, configuration = {}) {
  const options = retailLengthOptions(product);
  if (!options.length) return productPriceAmount(product);

  const requested = configuration.length?.value ?? product.customisation.length.defaultValue;
  const option = findLengthOption(product, requested);
  return validRetailPrice(option?.retailPrice) ? option.retailPrice : null;
}

export function canPurchaseProduct(product, { allowPlaceholderPrice = false } = {}) {
  const amount = productPriceAmount(product);
  if (product?.orderable !== true || amount === null || amount < 0) return false;

  return product.publication === "published" && (allowPlaceholderPrice === true || product.placeholderPrice === false);
}

export function productDisplayPrice(product) {
  const range = productPriceRange(product);
  if (range) {
    const currency = product.price?.currency || CURRENCY;
    const format = (amount, minimumFractionDigits) => amount.toLocaleString("en-AU", {
      minimumFractionDigits,
      maximumFractionDigits: 2,
    });
    return range.min === range.max
      ? `$${format(range.min, 2)} ${currency}`
      : `$${format(range.min, Number.isInteger(range.min) ? 0 : 2)}–$${format(range.max, Number.isInteger(range.max) ? 0 : 2)} ${currency}`;
  }

  return product?.price?.label || "Price on enquiry";
}

function normalisePriceDelta(value) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid customisation price adjustment.");
  }
  return toCents(amount) / 100;
}

function quantityValue(value) {
  const quantity = Math.floor(Number(value) || 1);
  return Math.max(1, Math.min(10, quantity));
}

function selectedValue(value) {
  if (value && typeof value === "object" && "value" in value) return value.value;
  return value;
}

function selectedId(value) {
  if (value && typeof value === "object" && "id" in value) return value.id;
  return value;
}

function selectedExtenderValue(value) {
  if (value && typeof value === "object") {
    if ("selected" in value && !value.selected) return "no";
    if ("value" in value) return value.value;
    if ("lengthCm" in value) return value.lengthCm;
    if ("selected" in value && value.selected) return "yes";
  }
  return value;
}

function valuesMatch(a, b) {
  const numberA = Number(a);
  const numberB = Number(b);
  if (Number.isFinite(numberA) && Number.isFinite(numberB)) {
    return Math.abs(numberA - numberB) < 0.0001;
  }
  return String(a) === String(b);
}

export function customisationForProduct(product) {
  return product?.customisation || {};
}

export function lengthOptionsForProduct(product) {
  const length = customisationForProduct(product).length;
  return Array.isArray(length?.options) ? length.options : [];
}

function productClasp(product, id) {
  if (Object.hasOwn(product.claspOptions || {}, id)) return { ...product.claspOptions[id], id };
  return Object.hasOwn(CLASP_OPTIONS, id) ? CLASP_OPTIONS[id] : null;
}

function productPendant(product, id) {
  if (Object.hasOwn(product.pendantOptions || {}, id)) return { ...product.pendantOptions[id], id };
  return Object.hasOwn(WALLET_CHAIN_PENDANT_OPTIONS, id) ? WALLET_CHAIN_PENDANT_OPTIONS[id] : null;
}

export function claspOptionsForProduct(product) {
  const config = customisationForProduct(product).clasp;
  if (!config?.enabled) return [];

  const allowed = Array.isArray(config.allowedOptionIds) ? config.allowedOptionIds : [];
  const includedId = String(config.includedOptionId || allowed[0] || "").trim();
  const ids = [
    includedId,
    ...allowed.filter((id) => id && id !== includedId),
  ].filter(Boolean);

  return ids
    .map((id) => productClasp(product, id))
    .filter(Boolean)
    .map((option) => {
      const overrides = config.optionOverrides?.[option.id];
      const name = overrides?.name ?? option.name;
      const priceDelta = option.id === includedId ? 0 : (overrides?.priceDelta ?? option.priceDelta);
      return {
        ...option,
        ...overrides,
        id: option.id,
        name,
        label: name,
        priceDelta: normalisePriceDelta(priceDelta),
        isIncluded: option.id === includedId,
        ...(product.repeatSizing && option.id !== includedId && !product.repeatSizing.sameLengthClaspIds.includes(option.id)
          && { needsLengthMeasurement: true }),
      };
    });
}

export function extenderOptionsForProduct(product) {
  const config = customisationForProduct(product).extender;
  if (!config?.enabled) return [];

  if (Array.isArray(config.options) && config.options.length) {
    return config.options;
  }

  const lengthCm = Number(config.lengthCm) || 3;
  return [
    {
      value: lengthCm,
      label: `${lengthCm.toLocaleString("en-AU", { maximumFractionDigits: 1 })} cm`,
      priceDelta: normalisePriceDelta(config.priceDelta),
    },
  ];
}

export function pendantOptionsForProduct(product) {
  const config = customisationForProduct(product).pendant;
  if (!config?.enabled) return [];

  const allowed = Array.isArray(config.allowedOptionIds) ? config.allowedOptionIds : [];
  const includedId = String(config.includedOptionId || allowed[0] || "").trim();
  const ids = [
    includedId,
    ...allowed.filter((id) => id && id !== includedId),
  ].filter(Boolean);

  return ids
    .map((id) => productPendant(product, id))
    .filter(Boolean)
    .map((option) => {
      const overrides = config.optionOverrides?.[option.id];
      const priceDelta = overrides?.priceDelta ?? (option.id === includedId ? 0 : option.priceDelta);
      return {
        ...option,
        ...overrides,
        id: option.id,
        name: overrides?.label ?? option.name ?? option.label,
        priceDelta: normalisePriceDelta(priceDelta),
        isIncluded: option.id === includedId,
        isDefault: option.id === includedId,
      };
    });
}

export function findLengthOption(product, value) {
  const wanted = selectedValue(value);
  if (typeof wanted !== "number" && (typeof wanted !== "string" || !/^\d+(?:\.\d+)?$/.test(wanted))) return null;
  return lengthOptionsForProduct(product).find((option) => option.value === Number(wanted)) || null;
}

export function findClaspOption(product, id) {
  const options = claspOptionsForProduct(product);
  const wanted = String(selectedId(id) || options[0]?.id || "").trim() || options[0]?.id || "";
  return options.find((option) => option.id === wanted) || null;
}

export function findExtenderOption(product, value) {
  const options = extenderOptionsForProduct(product);
  const wanted = selectedExtenderValue(value);
  if (wanted === undefined || wanted === null || wanted === "" || wanted === false || wanted === "no") {
    return null;
  }

  if (wanted === true || wanted === "true" || wanted === "yes" || wanted === "1") {
    return options.find((option) => valuesMatch(option.value, 3)) || options[0] || null;
  }

  return options.find((option) => valuesMatch(option.value, wanted)) || null;
}

export function claspSupportsExtender(product, claspId, extenderOption) {
  const config = customisationForProduct(product);
  if (!config.extender?.enabled) return false;

  const clasp = findClaspOption(product, claspId);
  if (config.clasp?.enabled && (!clasp || clasp.supportsExtender === false)) return false;

  return [config.extender.compatibleClaspIds, extenderOption?.compatibleClaspIds].every(
    (allowedIds) => allowedIds === undefined || (Array.isArray(allowedIds) && allowedIds.includes(clasp?.id)),
  );
}

function lengthBuildData(length, finishedTargetCm, claspId) {
  const construction = length.construction;
  if (!construction) return null;

  // The base is the measured weave length before any additional full repeats.
  const { wovenBaseCm, repeatCm, toleranceCm } = construction;
  const hardwareCm = construction.hardwareCmByClasp?.[claspId] ?? construction.hardwareCm;
  const overlapCm = construction.overlapCmByClasp?.[claspId] ?? construction.overlapCm ?? 0;
  if (!Number.isFinite(finishedTargetCm) || finishedTargetCm <= 0 ||
      !Number.isFinite(wovenBaseCm) || wovenBaseCm < 0 ||
      !Number.isFinite(repeatCm) || repeatCm <= 0 ||
      !Number.isFinite(toleranceCm) || toleranceCm < 0 ||
      !Number.isFinite(hardwareCm) || hardwareCm < 0 ||
      !Number.isFinite(overlapCm) || overlapCm < 0 || overlapCm > hardwareCm) {
    throw new Error("This product's finished length settings need confirmation.");
  }

  const netHardwareCm = hardwareCm - overlapCm;
  const repeats = Math.max(0, Math.round((finishedTargetCm - netHardwareCm - wovenBaseCm) / repeatCm));
  const wovenCm = Math.round((wovenBaseCm + repeats * repeatCm) * 1000) / 1000;
  const finishedCm = Math.round((wovenCm + netHardwareCm) * 1000) / 1000;
  if (Math.abs(finishedCm - finishedTargetCm) > toleranceCm + 0.000001) {
    throw new Error("Choose a different length or clasp. This combination falls outside the finishing tolerance.");
  }
  return { repeats, wovenCm, hardwareCm, ...(overlapCm ? { overlapCm } : {}), finishedCm };
}

export function findPendantOption(product, id) {
  const options = pendantOptionsForProduct(product);
  const wanted = String(selectedId(id) || options[0]?.id || "").trim() || options[0]?.id || "";
  return options.find((option) => option.id === wanted) || null;
}

export function normaliseProductConfiguration(product, selections = {}) {
  if (!product) throw new Error("Product is missing.");
  if (!product.orderable || productPriceAmount(product) === null) {
    throw new Error("This product is not currently orderable.");
  }

  const config = customisationForProduct(product);
  const normalised = {};
  const requestedLength = selectedValue(selections.length);
  if (!config.length?.enabled && requestedLength != null && requestedLength !== "") {
    throw new Error("Finished length selection is no longer available for this product.");
  }
  if (!config.clasp?.enabled && selectedId(selections.clasp)) {
    throw new Error("Clasp selection is no longer available for this product.");
  }
  if (!config.pendant?.enabled && selectedId(selections.pendant)) {
    throw new Error("Pendant selection is no longer available for this product.");
  }

  if (config.length?.enabled) {
    const value = requestedLength ?? config.length.defaultValue;
    if ((value === undefined || value === "") && config.length.required) {
      throw new Error("Choose a finished length before adding this piece to your cart.");
    }

    if (value !== undefined && value !== "") {
      const option = findLengthOption(product, value);
      if (!option) throw new Error("Choose a valid finished length for this product.");
      normalised.length = {
        value: option.value,
        label: option.label,
        ...(option.repeatCount !== undefined && { repeatCount: option.repeatCount }),
        ...(Object.hasOwn(option, "retailPrice")
          ? { retailPrice: option.retailPrice }
          : { priceDelta: normalisePriceDelta(option.priceDelta) }),
      };
    }
  }

  if (config.clasp?.enabled) {
    const option = findClaspOption(product, selections.clasp);
    if (!option) throw new Error("Choose a compatible clasp for this product.");
    normalised.clasp = {
      id: option.id,
      label: option.label || option.name,
      priceDelta: normalisePriceDelta(option.priceDelta),
      ...(product.type !== "bracelets" && { supportsExtender: option.supportsExtender !== false }),
      ...(option.needsLengthMeasurement && { needsLengthMeasurement: true }),
    };
  }

  if (normalised.length) {
    const claspId = normalised.clasp?.id;
    const finish = product.repeatSizing?.estimatedLengthsByClasp?.[claspId]?.[normalised.length.value];
    if (finish !== undefined) normalised.length.estimatedFinishedCm = finish;
    if (config.length.construction) {
      normalised.length.build = lengthBuildData(config.length, normalised.length.value, claspId);
    }
  }

  if (config.pendant?.enabled) {
    const option = findPendantOption(product, selections.pendant);
    if (!option) throw new Error("Choose a valid pendant option for this product.");
    normalised.pendant = {
      id: option.id,
      label: option.label || option.name,
      priceDelta: normalisePriceDelta(option.priceDelta),
    };
  }

  const requestedExtender = selectedExtenderValue(selections.extender);
  if (config.extender?.enabled) {
    const extenderOption = findExtenderOption(product, selections.extender);
    const wantsExtender = Boolean(extenderOption);
    if (wantsExtender && !claspSupportsExtender(product, normalised.clasp?.id, extenderOption)) {
      throw new Error("Extenders are not available with this clasp style.");
    }

    if (requestedExtender && requestedExtender !== "no" && !extenderOption) {
      throw new Error("Choose a valid extender length for this product.");
    }

    normalised.extender = {
      selected: wantsExtender,
      value: wantsExtender ? extenderOption.value : "",
      lengthCm: wantsExtender ? Number(extenderOption.value) : 0,
      label: wantsExtender ? (extenderOption.name || `${extenderOption.label} extender`) : "No extender",
      priceDelta: wantsExtender ? normalisePriceDelta(extenderOption.priceDelta) : 0,
    };
  } else if (requestedExtender && requestedExtender !== "no") {
    if (product.type === "bracelets") {
      throw new Error("Bracelet extenders are no longer available. Choose a finished bracelet length.");
    }
    throw new Error("Extenders are not available for this product.");
  }

  return normalised;
}

export function configuredUnitAmount(product, configuration = {}) {
  const base = configuredBaseAmount(product, configuration);
  if (base === null) return null;

  const additions = Object.values(configuration).reduce(
    (total, option) => total + toCents(normalisePriceDelta(option?.priceDelta)),
    0,
  );

  const total = (toCents(base) + additions) / 100;
  if (total < 0) throw new Error("This configuration has an invalid price.");
  return total;
}

export function selectedLengthLabel(length) {
  return length?.estimatedFinishedCm === undefined ? length?.label
    : `Approx. ${length.estimatedFinishedCm} cm (${length.repeatCount} repeats)`;
}

export function selectionSummary(configuration = {}) {
  return [
    selectedLengthLabel(configuration.length),
    configuration.clasp?.label,
    configuration.clasp?.needsLengthMeasurement ? "Finished length to confirm" : "",
    configuration.pendant?.label,
    configuration.extender?.selected ? configuration.extender.label : "",
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(" · ");
}

export function cartLineKey(productId, configuration = {}) {
  const length = configuration.length?.value ?? "";
  const clasp = configuration.clasp?.id ?? "";
  const pendant = configuration.pendant?.id ?? "";
  const extender = configuration.extender?.selected
    ? `extender:${configuration.extender.lengthCm || configuration.extender.value}`
    : "no-extender";
  return [productId, `length:${length}`, `clasp:${clasp}`, `pendant:${pendant}`, extender].join("|");
}

export function configuredCartLine(input = {}, options = {}) {
  const productId = String(input.productId || input.id || "").trim();
  const product = productById(productId);
  if (!product) throw new Error("Cart contains an unknown product.");
  if (!canPurchaseProduct(product, options)) {
    throw new Error("This product is not currently available for checkout.");
  }

  const configuration = normaliseProductConfiguration(product, input.selections || {});
  const basePrice = configuredBaseAmount(product, configuration);
  const finalUnitPrice = configuredUnitAmount(product, configuration);
  if (finalUnitPrice === null) throw new Error("This length has no valid retail price.");
  const quantity = quantityValue(input.quantity);
  const key = cartLineKey(product.id, configuration);

  return {
    key,
    id: key,
    productId: product.id,
    productName: product.name,
    quantity,
    basePrice,
    finalUnitPrice,
    price: finalUnitPrice,
    lineTotal: (toCents(finalUnitPrice) * quantity) / 100,
    selections: configuration,
    lineSummary: selectionSummary(configuration),
    product,
  };
}

export function checkoutConfiguredLineItem(input = {}, options = {}) {
  const line = configuredCartLine(input, options);
  const name = line.lineSummary
    ? `${line.productName} - ${line.lineSummary}`
    : line.productName;

  return {
    id: line.productId,
    cartKey: line.key,
    name,
    productName: line.productName,
    quantity: line.quantity,
    unitAmount: line.finalUnitPrice,
    lineTotal: line.lineTotal,
    selections: line.selections,
    selectionSummary: line.lineSummary,
    specifications: line.product.specifications,
    material: line.product.material,
    weave: line.product.weave,
  };
}

export function checkoutProductById(id, options = {}) {
  const product = productById(id);
  const amount = productPriceAmount(product);

  if (!canPurchaseProduct(product, options)) return null;

  return {
    id: product.id,
    name: product.name,
    unitAmount: amount,
  };
}

export function validateProductCatalogue(drafts = []) {
  const issues = [];
  const ids = new Set();
  const slugs = new Set();

  [...GLOAMWEALD_PRODUCTS, ...GLOAMWEALD_ARCHIVED_PRODUCTS, ...drafts.map(resolveProduct)].forEach((product) => {
    const label = product?.id || product?.name || "Unnamed product";

    if (!product?.id) issues.push("A product is missing an id.");
    if (ids.has(product.id)) issues.push(`Duplicate product id: ${product.id}`);
    ids.add(product.id);

    const slug = productSlug(product);
    if (!slug) issues.push(`${label} is missing a slug.`);
    if (slugs.has(slug)) issues.push(`Duplicate product slug: ${slug}`);
    slugs.add(slug);

    if (product.publication !== "draft" && !product?.name) issues.push(`${label} is missing a name.`);
    if (product.type && !Object.hasOwn(PRODUCT_TYPE_CONFIG, product.type)) issues.push(`${label} has an unsupported product type.`);
    if (product.profile && !Object.hasOwn(PRODUCT_PROFILES, product.profile)) {
      issues.push(`${label} has an unknown profile: ${product.profile}.`);
    }

    const aesthetics = [...(product.aesthetics || []), ...Object.values(product.pendantAesthetics || {}).flat()];
    aesthetics.forEach((aesthetic) => {
      if (!Object.hasOwn(PRODUCT_AESTHETICS, aesthetic)) issues.push(`${label} has an unknown aesthetic: ${aesthetic}.`);
    });

    const amount = productPriceAmount(product);
    if (product?.orderable && amount === null) issues.push(`${label} is orderable but has no numeric price.`);
    if (amount !== null && amount < 0) issues.push(`${label} has a negative price.`);

    if (!Array.isArray(product?.images)) {
      issues.push(`${label} has invalid images data.`);
    } else {
      product.images.forEach((image, index) => {
        if (!image?.src || !image?.alt) {
          issues.push(`${label} image ${index + 1} needs src and alt text.`);
        }
      });
    }

    const config = customisationForProduct(product);

    if (config.length?.enabled) {
      const options = lengthOptionsForProduct(product);
      if (config.length.required && !options.length) {
        issues.push(`${label} requires length but has no length options.`);
      }
      if (config.length.defaultValue !== undefined && !findLengthOption(product, config.length.defaultValue)) {
        issues.push(`${label} has a default length that is not an available option.`);
      }

      const values = new Set();
      options.forEach((option) => {
        const key = String(option.value);
        if (values.has(key)) issues.push(`${label} has duplicate length option ${key}.`);
        values.add(key);
        if (!option.label) issues.push(`${label} has a length option without a label.`);
        if (Object.hasOwn(option, "retailPrice") && !validRetailPrice(option.retailPrice)) {
          issues.push(`${label} has an invalid length price.`);
        }
        if (!Number.isFinite(Number(option.priceDelta ?? 0))) issues.push(`${label} has an invalid length modifier.`);
      });
    }

    if (config.clasp?.enabled) {
      const allowed = Array.isArray(config.clasp.allowedOptionIds) ? config.clasp.allowedOptionIds : [];
      if (!config.clasp.includedOptionId) {
        issues.push(`${label} needs an included clasp option.`);
      } else if (!productClasp(product, config.clasp.includedOptionId)) {
        issues.push(`${label} includes unknown clasp option ${config.clasp.includedOptionId}.`);
      } else if (!allowed.includes(config.clasp.includedOptionId)) {
        issues.push(`${label} included clasp must also be in allowedOptionIds.`);
      }

      allowed.forEach((id) => {
        if (!productClasp(product, id)) issues.push(`${label} allows unknown clasp option ${id}.`);
        if (!Number.isFinite(Number(config.clasp.optionOverrides?.[id]?.priceDelta ?? productClasp(product, id)?.priceDelta ?? 0))) {
          issues.push(`${label} clasp option ${id} has an invalid price modifier.`);
        }
      });
    }

    if (config.extender?.enabled) {
      const options = extenderOptionsForProduct(product);
      if (!options.length) issues.push(`${label} has no extender options.`);
      options.forEach((option) => {
        const lengthCm = Number(option.value);
        if (!Number.isFinite(lengthCm) || lengthCm <= 0) {
          issues.push(`${label} has an invalid extender length.`);
        }
        if (!option.label) issues.push(`${label} has an extender option without a label.`);
        if (!Number.isFinite(Number(option.priceDelta ?? 0))) {
          issues.push(`${label} has an invalid extender price modifier.`);
        }
      });
    }

    if (config.pendant?.enabled) {
      const allowed = Array.isArray(config.pendant.allowedOptionIds) ? config.pendant.allowedOptionIds : [];
      const options = pendantOptionsForProduct(product);
      if (config.pendant.required && !options.length) {
        issues.push(`${label} requires pendant selection but has no pendant options.`);
      }

      if (!config.pendant.includedOptionId) {
        issues.push(`${label} needs an included pendant option.`);
      } else if (!productPendant(product, config.pendant.includedOptionId)) {
        issues.push(`${label} includes unknown pendant option ${config.pendant.includedOptionId}.`);
      } else if (!allowed.includes(config.pendant.includedOptionId)) {
        issues.push(`${label} included pendant must also be in allowedOptionIds.`);
      }

      allowed.forEach((id) => {
        if (!productPendant(product, id)) issues.push(`${label} allows unknown pendant option ${id}.`);
        if (!Number.isFinite(Number(config.pendant.optionOverrides?.[id]?.priceDelta ?? productPendant(product, id)?.priceDelta ?? 0))) {
          issues.push(`${label} pendant option ${id} has an invalid price modifier.`);
        }
      });
    }
  });

  return issues;
}
