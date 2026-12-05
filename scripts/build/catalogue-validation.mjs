// Use the same option resolution and pricing as checkout. An impossible weave/clasp pair
// is allowed when each offered option still has a usable configuration.
export function validateResolvedCatalogue(catalogue, warn) {
  const issues = [];
  const { GLOAMWEALD_PRODUCTS, customisationForProduct, lengthOptionsForProduct, claspOptionsForProduct,
    pendantOptionsForProduct, extenderOptionsForProduct, claspSupportsExtender, normaliseProductConfiguration,
    configuredUnitAmount, findLengthOption, findExtenderOption } = catalogue;
  for (const product of GLOAMWEALD_PRODUCTS) {
    const issue = (field, message) => issues.push(`${product.id} · ${field} · ${message}`);
    const config = customisationForProduct(product);
    const lengths = config.length?.enabled ? lengthOptionsForProduct(product) : [];
    const clasps = claspOptionsForProduct(product);
    const pendants = pendantOptionsForProduct(product);
    const extenders = extenderOptionsForProduct(product);
    const claspIds = new Set(clasps.map(({ id }) => id));

    const alternativeClaspIds = new Set(clasps.filter((clasp) => !clasp.isIncluded).map(({ id }) => id));
    for (const id of product.repeatSizing?.sameLengthClaspIds ?? []) {
      if (!alternativeClaspIds.has(id)) {
        issue("lengthPricing.sameLengthClaspIds", 'Choose an offered alternative clasp instead of "' + id + '".');
      }
    }
    for (const id of Object.keys(product.repeatSizing?.estimatedLengthsByClasp ?? {})) {
      if (!alternativeClaspIds.has(id)) issue("lengthPricing.estimatedClaspOffsetsCm", 'Choose an offered alternative clasp instead of "' + id + '".');
    }
    for (const clasp of clasps.filter((option) => option.needsLengthMeasurement)) {
      warn(product.id, "lengthPricing", 'Measure the finished length separately with clasp "' + clasp.id + '".');
    }

    for (const name of ["clasp", "pendant"]) {
      const option = config[name];
      for (const id of Object.keys(option?.optionOverrides || {})) {
        if (!option.allowedOptionIds?.includes(id)) issue(`customisation.${name}.optionOverrides.${id}`, "Offer this option before overriding it.");
      }
    }
    for (const entry of [config.extender, ...extenders]) {
      for (const id of entry?.compatibleClaspIds || []) {
        if (!claspIds.has(id)) issue("customisation.extender.compatibleClaspIds", `Clasp "${id}" is not offered for this product.`);
      }
    }
    for (const field of ["hardwareCmByClasp", "overlapCmByClasp"]) {
      for (const id of Object.keys(config.length?.construction?.[field] || {})) {
        if (!claspIds.has(id)) issue(`customisation.length.construction.${field}.${id}`, "Choose a clasp offered for this product.");
      }
    }
    for (const option of lengths) {
      if (findLengthOption(product, option.value) !== option) issue("customisation.length.options", `Duplicate effective length ${option.value}.`);
    }
    for (const option of extenders) {
      if (findExtenderOption(product, option.value) !== option) {
        // The single-length legacy extender synthesises options on every call.
        if (config.extender.options?.length) issue("customisation.extender.options", `Duplicate effective extender length ${option.value}.`);
      }
    }
    if (!product.orderable) continue;

    const lengthsOffered = lengths.length ? lengths.map(({ value }) => value) : [undefined];
    const claspsOffered = clasps.length ? clasps.map(({ id }) => id) : [undefined];
    const pendantsOffered = pendants.length ? pendants.map(({ id }) => id) : [undefined];
    const extendersOffered = [undefined, ...extenders];
    if (lengthsOffered.length * claspsOffered.length * pendantsOffered.length * extendersOffered.length > 10_000) {
      issue("customisation", "Reduce the option count. This product has more than 10,000 combinations to verify.");
      continue;
    }
    const usable = { length: new Set(), clasp: new Set(), pendant: new Set(), extender: new Set() };
    let firstInvalid;
    for (const length of lengthsOffered) {
      for (const clasp of claspsOffered) {
        for (const pendant of pendantsOffered) {
          for (const extender of extendersOffered) {
            if (extender && !claspSupportsExtender(product, clasp, extender)) continue;
            const selection = { length, clasp, pendant, extender: extender?.value };
            try {
              const price = configuredUnitAmount(product, normaliseProductConfiguration(product, selection));
              if (!(price > 0)) throw new Error("The final configured price must be greater than zero.");
              for (const [key, value] of Object.entries(selection)) usable[key].add(value);
            } catch (error) {
              if (error.message.includes("outside the finishing tolerance")) continue;
              firstInvalid ||= `${Object.entries(selection).filter(([, value]) => value !== undefined)
                .map(([key, value]) => `${key}=${value}`).join(", ") || "Default configuration"} · ${error.message}`;
            }
          }
        }
      }
    }
    if (firstInvalid) issue("price/customisation", firstInvalid);
    for (const [name, options] of Object.entries({ length: lengthsOffered, clasp: claspsOffered, pendant: pendantsOffered,
      extender: extenders.map(({ value }) => value) })) {
      for (const option of options) if (!usable[name].has(option) && !firstInvalid) {
        issue(`customisation.${name}`, `No usable purchase includes ${option ?? "the default selection"}.`);
      }
    }
    if (config.length?.defaultValue !== undefined && !firstInvalid) {
      try {
        normaliseProductConfiguration(product);
      } catch (error) {
        issue("customisation.length.defaultValue", `The default selection is invalid. ${error.message}`);
      }
    }
  }
  return issues;
}
