import fs from "node:fs/promises";
import path from "node:path";
import Ajv from "ajv";
import MarkdownIt from "markdown-it";
import { parse } from "yaml";
import { assetUrl } from "../../src/asset-paths.js";
import { generateLengthPrices } from "./length-pricing.mjs";
import { PUBLIC_PAGES } from "./public-files.mjs";

const read = (file) => fs.readFile(file, "utf8");
const markdown = new MarkdownIt({ html: false });
export function assetPathFromUrl(url) {
  const [pathname] = url.split(/[?#]/);
  return decodeURIComponent(pathname.replace(/^\.?\//, ""));
}

const renderImage = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const token = tokens[index];
  const source = token.attrGet("src");
  const filename = assetPathFromUrl(source);
  env.images.push({ src: filename });
  token.attrSet("src", "/" + assetUrl(filename) + source.slice(source.split(/[?#]/)[0].length));
  return renderImage(tokens, index, options, env, renderer);
};

function renderLore(source) {
  const images = [];
  const loreHtml = markdown.render(source, { images });
  return { loreHtml, ...(images.length ? { loreImages: images } : {}) };
}

const definitions = new Ajv({ allErrors: true, strict: false, multipleOfPrecision: 8 });
const kinds = ["common", "length-pricing", "product", "collection", "story", "catalogue", "presets", "shipping", "site", "world"];

export class ContentError extends Error {}

export function validateSchema(kind, value, file) {
  const validator = definitions.getSchema(`${kind}.schema.json`);
  if (validator(value)) return [];
  return validator.errors.filter((error) => error.keyword !== "if").map((error) => {
    const property = [error.instancePath, error.params.additionalProperty || error.params.missingProperty]
      .filter(Boolean).join("/").split("/").filter(Boolean).join(".") || "content";
    const suggestion = error.keyword === "additionalProperties" ? "Remove this field or check its spelling against the schema."
      : error.keyword === "enum" ? `Choose ${error.params.allowedValues.join(", ")}.`
        : error.keyword === "type" ? `Enter a value of type ${error.params.type}.`
          : error.keyword === "required" ? "Add this required field." : error.message;
    return `${file} · ${property} · ${suggestion}`;
  });
}

export async function loadContent() {
  for (const kind of kinds) {
    const key = `${kind}.schema.json`;
    if (!definitions.getSchema(key)) definitions.addSchema(JSON.parse(await read(`schemas/${key}`)), key);
  }

  const errors = [];
  const warnings = [];
  const error = (file, field, message) => errors.push(`${file} · ${field} · ${message}`);
  const warn = (file, field, message) => warnings.push(`${file} · ${field} · ${message}`);
  async function load(file, kind) {
    try {
      const text = await read(file);
      const sections = kind === "story" && text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
      if (kind === "story" && !sections) throw new Error("Add YAML metadata between two --- lines.");
      const fields = sections ? parse(sections[1]) : JSON.parse(text);
      const findings = validateSchema(kind, fields, file);
      errors.push(...findings);
      if (findings.length) return null;
      if (sections) return { ...fields, lore: sections[2].trim(), ...renderLore(sections[2].trim().replace(/\n[ \t]+\n/g, "\n")) };
      return fields;
    } catch (cause) {
      error(file, "content", cause.message);
      return null;
    }
  }

  async function records(directory, extension, kind) {
    const result = [];
    for (const name of (await fs.readdir(directory)).sort()) {
      if (!name.endsWith(extension)) continue;
      const file = path.join(directory, name);
      const value = await load(file, kind);
      if (value) result.push({ ...value, publication: value.publication ?? "draft", file });
    }
    const seen = new Map();
    for (const entry of result) {
      if (seen.has(entry.id)) error(entry.file, "id", `ID "${entry.id}" is already used in ${seen.get(entry.id).file}.`);
      else seen.set(entry.id, entry);
    }
    return [result, seen];
  }

  const [[products, productIndex], [collections, collectionIndex], [stories, storyIndex], settings, presets, site, world, shipping, intro] = await Promise.all([
    records("content/products", ".json", "product"),
    records("content/collections", ".json", "collection"),
    records("content/stories", ".md", "story"),
    load("content/settings/catalogue.json", "catalogue"),
    load("content/settings/product-presets.json", "presets"),
    load("content/settings/site.json", "site"),
    load("content/settings/world.json", "world"),
    load("content/settings/shipping.json", "shipping"),
    read("content/settings/world-introduction.md"),
  ]);
  if (errors.length) throw new ContentError(errors.join("\n"));

  const htmlFiles = PUBLIC_PAGES;
  const routes = new Map(htmlFiles.map((file) => ["/" + file.replace(/\.html$/, ""), file]));
  routes.set("/collection-classics", "_redirects");
  routes.set("/collections", "_redirects");
  routes.set("/404", "generated not-found page");
  function route(file, field, url) {
    const key = url.toLowerCase().replace(/\.html$/, "");
    if (routes.has(key)) error(file, field, `URL "${url}" already belongs to ${routes.get(key)}.`);
    else routes.set(key, file);
  }
  function relationship(entry, field, target, id) {
    if (!id) return;
    const record = target.get(id);
    if (!record) error(entry.file, field, `Reference "${id}" does not exist.`);
    else if (entry.publication === "published" && record.publication !== "published") {
      warn(entry.file, field, `"${id}" is ${record.publication}. Its public link is omitted.`);
    }
  }

  const themeCss = await read("style.css");
  for (const entry of collections) {
    entry.url ??= `collection-${entry.id}.html`;
    route(entry.file, "url", "/" + entry.url);
    for (const alias of entry.legacyUrls || []) route(entry.file, "legacyUrls", "/" + alias);
    if (entry.theme && !["hero", "card"].every((kind) => new RegExp(`\\.collection-${kind}--${entry.theme}(?![\\w-])`).test(themeCss))) {
      error(entry.file, "theme", `Unknown collection theme "${entry.theme}". Supply a theme with both hero and card styles.`);
    }
    if (entry.lore?.markdown) {
      if (entry.lore.paragraphs?.length) error(entry.file, "lore", "Choose Markdown or inline paragraphs.");
      try {
        Object.assign(entry, renderLore(await read(path.join("content/collections", entry.lore.markdown))));
      } catch {
        error(entry.file, "lore.markdown", `File "${entry.lore.markdown}" is missing from content/collections/.`);
      }
    }
  }
  for (const entry of stories) {
    route(entry.file, "id", "/stories/" + entry.id);
    for (const alias of entry.legacySlugs || []) route(entry.file, "legacySlugs", "/stories/" + alias);
    if (entry.publication === "published" && !entry.lore) error(entry.file, "story", "Add the story below the metadata.");
    if (entry.publication === "published" && !entry.excerpt) warn(entry.file, "excerpt", "Add a short description for The Weald and search previews when available.");
    if (entry.category && !world.categories.includes(entry.category)) error(entry.file, "category", `Choose ${world.categories.join(", ")}.`);
    relationship(entry, "collectionId", collectionIndex, entry.collectionId);
  }
  for (const [id, type] of Object.entries(settings.types)) {
    route("content/settings/catalogue.json", `types.${id}.slug`, "/types/" + type.slug);
    if (id !== type.slug) route("content/settings/catalogue.json", `types.${id}`, "/types/" + id);
  }
  for (const entry of products) {
    if (entry.lengthPricing) {
      const conflictingField = ["lengthPrices", "presetLengths", "defaultLengthCm"].find((field) => Object.hasOwn(entry, field));
      if (conflictingField || entry.price?.amount !== undefined) {
        error(entry.file, "lengthPricing", "Remove " + (conflictingField ?? "price.amount") + " when using a pricing rule.");
        continue;
      }
      if (entry.lengthPricing.method === "per-repeat" && entry.customisation?.length?.construction) {
        error(entry.file, "customisation.length.construction", "Use the per-repeat rule as the source of finished measurements.");
        continue;
      }
      try {
        Object.assign(entry, generateLengthPrices(entry.lengthPricing));
        delete entry.lengthPricing;
      } catch (cause) {
        error(entry.file, "lengthPricing", cause.message);
        continue;
      }
    }
    const { file, publication, id, collection, legacySlugs, storyIds, lengthPrices, presetLengths, customisation } = entry;
    if (publication === "archived" && !entry.name) error(file, "name", "Keep the name for archived URLs and saved carts.");
    if (entry.type && !Object.hasOwn(settings.types, entry.type)) error(file, "type", `Unknown type "${entry.type}".`);
    if (entry.preset && !Object.hasOwn(presets.products, entry.preset)) error(file, "preset", `Unknown preset "${entry.preset}".`);
    if (entry.useStandardLengths && !presets.products[entry.preset]?.provisionalLength) {
      error(file, "useStandardLengths", "Choose a preset that supplies standard length ranges.");
    }
    const preset = presets.products[entry.preset];
    if (entry.useStandardLengths && (lengthPrices || customisation?.length)) {
      error(file, "useStandardLengths", "Remove this when using lengthPrices, lengthPricing or customisation.length.");
    }
    if (entry.defaultLengthCm !== undefined && !lengthPrices) {
      error(file, "defaultLengthCm", "Use this with lengthPrices. For custom lengths, use customisation.length.defaultValue.");
    }
    if (presetLengths && !lengthPrices) error(file, "presetLengths", "Price each preset length in lengthPrices.");
    if (presetLengths && customisation?.length?.inputType === "select") {
      error(file, "customisation.length.inputType", "Preset lengths use buttons. Remove the select override.");
    }
    if (Object.hasOwn(entry.alternativeClasps || {}, entry.includedClaspId || preset?.includedClaspId || "")) {
      error(file, "alternativeClasps", "Keep the included clasp out of the alternative list.");
    }
    for (const [name, options] of Object.entries(customisation || {})) {
      if (options?.enabled === false && (options.options?.length || options.allowedOptionIds?.length ||
          options.includedOptionId || options.optionOverrides || options.defaultValue !== undefined ||
          options.compatibleClaspIds || options.lengthCm !== undefined || options.priceDelta !== undefined)) {
        error(file, `customisation.${name}`, "Remove option settings from a disabled selector.");
      }
    }
    if (customisation?.extender?.options?.length && (customisation.extender.lengthCm !== undefined || customisation.extender.priceDelta !== undefined)) {
      error(file, "customisation.extender", "Choose an extender options list or single-length settings.");
    }
    if (entry.type === "bracelets" && customisation?.extender) {
      error(file, "customisation.extender", "Remove bracelet extender settings. Configure finished bracelet lengths instead.");
    }
    if (publication === "published") {
      if (!entry.images?.length) warn(file, "images", "Add a product photograph when available.");
      if (!entry.description) warn(file, "description", "Add a description for shoppers.");
      if (!entry.material && !preset?.material) warn(file, "material", "Describe the material when applicable.");
    }
    if (entry.alternativeClasps && !entry.includedClaspId && !preset?.includedClaspId) {
      error(file, "includedClaspId", "Choose the included clasp or a preset that supplies it.");
    }
    relationship(entry, "collection", collectionIndex, collection);
    for (const [field, slug] of [["slug", entry.slug ?? id], ...(legacySlugs || []).map((alias, i) => [`legacySlugs[${i}]`, alias])]) {
      route(file, field, `/products/${slug}`);
    }
    for (const story of storyIds || []) relationship(entry, "storyIds", storyIndex, story);
    if (entry.primaryStoryId && !storyIds?.includes(entry.primaryStoryId)) error(file, "primaryStoryId", "List the primary story in storyIds.");
    for (const [field, ids, map] of [
      ["profile", entry.profile ? [entry.profile] : [], settings.profiles],
      ["components", entry.components || [], settings.components],
      ["aesthetics", [...(entry.aesthetics || []), ...Object.values(entry.pendantAesthetics || {}).flat()], settings.aesthetics],
    ]) for (const item of ids) if (!Object.hasOwn(map, item)) error(file, field, `Unknown classification "${item}".`);

    if (lengthPrices) {
      const lengths = Object.keys(lengthPrices).map(Number);
      if (new Set(lengths).size !== lengths.length) error(file, "lengthPrices", "Two keys specify the same length.");
      if (!lengths.includes(entry.defaultLengthCm)) error(file, "defaultLengthCm", "Choose one of the listed lengths.");
      if (presetLengths) {
        for (const value of presetLengths) {
          if (!lengths.includes(value)) error(file, "presetLengths", `Add a price for ${value} cm in lengthPrices.`);
        }
        if (!presetLengths.includes(entry.defaultLengthCm)) {
          error(file, "defaultLengthCm", "Choose one of the presetLengths for the default selection.");
        }
      }
      if (entry.price?.amount !== undefined) error(file, "price.amount", "Use a fixed price or lengthPrices.");
      if (customisation?.length?.options || customisation?.length?.defaultValue !== undefined || customisation?.length?.enabled === false || customisation?.length?.required === false) {
        error(file, "customisation.length", "Use lengthPrices to supply the lengths, prices and default length.");
      }
    }
    if (customisation?.clasp && (entry.includedClaspId || entry.alternativeClasps)) error(file, "customisation.clasp", "Choose full clasp configuration or includedClaspId and alternativeClasps.");
    if (customisation?.pendant && entry.pendantId) error(file, "customisation.pendant", "Choose full pendant configuration or pendantId.");
    if (entry.orderable && publication === "published" && !lengthPrices && entry.price?.amount === undefined &&
        !customisation?.length?.options?.some((option) => option.retailPrice !== undefined)) {
      error(file, "price.amount", "Enter a fixed price or an explicit price for each length.");
    }
    const lengthOptions = customisation?.length?.options;
    if (lengthOptions?.some((option) => option.retailPrice !== undefined) &&
        (lengthOptions.some((option) => option.retailPrice === undefined || option.priceDelta !== undefined) || entry.price?.amount !== undefined)) {
      error(file, "customisation.length.options", "Use full retail prices for every length, or use one fixed price with length surcharges.");
    }
  }

  const standard = shipping.methods["au-standard"];
  const international = shipping.methods["international-quote"];
  const shippingFile = "content/settings/shipping.json";
  if (!standard?.countries.includes("AU") || standard.quoteRequired) {
    error(shippingFile, "methods.au-standard", "Keep a priced default method for Australia.");
  }
  if (!international?.countries.includes("INTL") || !international.quoteRequired) {
    error(shippingFile, "methods.international-quote", "Keep the international quote-only method.");
  }
  for (const [id, method] of Object.entries(shipping.methods)) {
    if (method.quoteRequired !== (method.baseAmount === null) && (method.quoteRequired || method.baseAmount === null)) {
      error("content/settings/shipping.json", `methods.${id}.baseAmount`, "Use null for a quote-only method and an amount for domestic checkout.");
    }
    if (method.countries.includes("INTL") && (!method.quoteRequired || method.countries.includes("AU"))) {
      error("content/settings/shipping.json", `methods.${id}.countries`, "International delivery is quote-only. Use separate domestic methods.");
    }
    if (method.countries.includes("AU") && (method.quoteRequired || !method.requiresAddress || !method.displayLabel)) {
      error(shippingFile, `methods.${id}`, "Australian tracked methods need a price, address, and displayed description.");
    }
    if (method.thresholdRate !== undefined && ((id === "au-standard" && method.thresholdRate !== 0) ||
        (id === "au-express" && (method.thresholdRate <= 0 || standard?.thresholdRate !== 0)) ||
        !["au-standard", "au-express"].includes(id) || shipping.freeStandardThreshold <= 0)) {
      error(shippingFile, `methods.${id}.thresholdRate`, "Use zero for free standard shipping and a positive express upgrade at a positive threshold.");
    }
    if (method.thresholdRate !== undefined && (method.baseAmount == null || method.thresholdRate > method.baseAmount)) {
      error("content/settings/shipping.json", `methods.${id}.thresholdRate`, "Enter a discounted domestic rate at or below the base amount.");
    }
  }

  const sharedPresets = "content/settings/product-presets.json";
  for (const [id, preset] of Object.entries(presets.products)) {
    if (preset.includedClaspId && !Object.hasOwn(settings.clasps, preset.includedClaspId)) {
      error(sharedPresets, `products.${id}.includedClaspId`, "Choose an existing shared clasp.");
    }
    const ranges = preset.provisionalLength?.ranges || [];
    const field = `products.${id}.provisionalLength.ranges`;
    let count = 0;
    const seen = new Set();
    for (const range of ranges) {
      const steps = (range.to - range.from) / range.step;
      if (steps < 0 || steps > 100) {
        error(sharedPresets, field, "Use an increasing range with at most 101 options.");
        continue;
      }
      if (Math.abs(steps - Math.round(steps)) > 0.0001) error(sharedPresets, field, "Choose boundaries that align with the step.");
      for (let value = range.from; value <= range.to + 0.0001; value += range.step) {
        const rounded = Math.round(value * 10) / 10;
        if (++count > 101) {
          error(sharedPresets, field, "Offer at most 101 effective lengths per preset.");
          break;
        }
        if (seen.has(rounded)) {
          error(sharedPresets, field, `Duplicate effective length ${rounded}. Check overlapping ranges or steps smaller than 0.1 cm.`);
          break;
        }
        seen.add(rounded);
      }
    }
    const extenderValues = preset.extender?.options?.map(({ value }) => Number(value)) || [];
    if (new Set(extenderValues).size !== extenderValues.length) {
      error(sharedPresets, `products.${id}.extender.options`, "Remove duplicate extender lengths.");
    }
  }
  if (errors.length) throw new ContentError(errors.join("\n"));

  const byOrder = (a, b) => (a.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? Number.MAX_SAFE_INTEGER) || a.file.localeCompare(b.file, "en");
  const stripFile = ({ file, ...data }) => data;
  const archivedProduct = ({ id, name, slug, legacySlugs }) => ({ id, name, slug, legacySlugs, publication: "archived" });
  const publicCollections = collections.filter((entry) => entry.publication === "published").sort(byOrder).map(stripFile);
  const publishedCollectionIds = new Set(publicCollections.map(({ id }) => id));
  const publicStories = stories.filter((entry) => entry.publication === "published").sort(byOrder).map((entry) => {
    const record = stripFile(entry);
    if (!publishedCollectionIds.has(record.collectionId)) delete record.collectionId;
    return record;
  });
  const publishedStoryIds = new Set(publicStories.map(({ id }) => id));
  const publicProducts = products.filter((entry) => entry.publication !== "draft").sort(byOrder).map((entry) => {
    if (entry.publication === "archived") return archivedProduct(entry);
    const record = stripFile(entry);
    if (!publishedCollectionIds.has(record.collection)) delete record.collection;
    if (record.storyIds) record.storyIds = record.storyIds.filter((id) => publishedStoryIds.has(id));
    if (!publishedStoryIds.has(record.primaryStoryId)) delete record.primaryStoryId;
    return record;
  });
  return {
    data: { products: publicProducts, collections: publicCollections, stories: publicStories,
      world: { ...world, book: { ...world.book, paragraphs: intro.trim().split(/\r?\n\s*\r?\n/) } },
      settings: { ...settings, presets }, shipping, site, cardImagePaths: [] },
    records: { products, collections, stories, productIndex }, htmlFiles, warnings,
  };
}
