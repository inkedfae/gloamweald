import fs from "node:fs/promises";
import path from "node:path";
import Ajv from "ajv";
import MarkdownIt from "markdown-it";
import { parse } from "yaml";
import { PUBLIC_PAGES } from "./public-files.mjs";

const read = (file) => fs.readFile(file, "utf8");
const markdown = new MarkdownIt({ html: false });
const definitions = new Ajv({ allErrors: true, strict: false, multipleOfPrecision: 8 });
const kinds = ["common", "product", "collection", "story", "catalogue", "presets", "shipping", "site", "world"];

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
      if (sections) return { ...fields, lore: sections[2].trim(), loreHtml: markdown.render(sections[2].trim().replace(/\n[ \t]+\n/g, "\n")) };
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
        entry.loreHtml = markdown.render(await read(path.join("content/collections", entry.lore.markdown)));
      } catch {
        error(entry.file, "lore.markdown", `File "${entry.lore.markdown}" is missing from content/collections/.`);
      }
    }
  }
  for (const entry of stories) {
    route(entry.file, "id", "/stories/" + entry.id);
    for (const alias of entry.legacySlugs || []) route(entry.file, "legacySlugs", "/stories/" + alias);
    if (entry.publication === "published" && !entry.lore) error(entry.file, "story", "Add the story below the metadata.");
    if (entry.category && !world.categories.includes(entry.category)) error(entry.file, "category", `Choose ${world.categories.join(", ")}.`);
    relationship(entry, "collectionId", collectionIndex, entry.collectionId);
  }
  for (const [id, type] of Object.entries(settings.types)) {
    route("content/settings/catalogue.json", `types.${id}.slug`, "/types/" + type.slug);
    if (id !== type.slug) route("content/settings/catalogue.json", `types.${id}`, "/types/" + id);
  }
  for (const entry of products) {
    const { file, publication, id, collection, legacySlugs, storyIds, lengthPrices, customisation } = entry;
    if (publication === "archived" && !entry.name) error(file, "name", "Keep the name for archived URLs and saved carts.");
    if (entry.type && !Object.hasOwn(settings.types, entry.type)) error(file, "type", `Unknown type "${entry.type}".`);
    if (entry.preset && !Object.hasOwn(presets.products, entry.preset)) error(file, "preset", `Unknown preset "${entry.preset}".`);
    if (entry.useStandardLengths && !presets.products[entry.preset]?.provisionalLength) {
      error(file, "useStandardLengths", "Choose a preset that supplies standard length ranges.");
    }
    const preset = presets.products[entry.preset];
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
      if (entry.price?.amount !== undefined) error(file, "price.amount", "Use a fixed price or lengthPrices.");
      if (customisation?.length?.options || customisation?.length?.defaultValue !== undefined || customisation?.length?.enabled === false) {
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

  if (!Object.hasOwn(shipping.methods, "au-standard")) {
    error("content/settings/shipping.json", "methods", "Keep au-standard as the default domestic method.");
  }
  for (const [id, method] of Object.entries(shipping.methods)) {
    if (method.quoteRequired !== (method.baseAmount === null) && (method.quoteRequired || method.baseAmount === null)) {
      error("content/settings/shipping.json", `methods.${id}.baseAmount`, "Use null for a quote-only method and an amount for domestic checkout.");
    }
    if (method.countries.includes("INTL") && (!method.quoteRequired || method.countries.includes("AU"))) {
      error("content/settings/shipping.json", `methods.${id}.countries`, "International delivery is quote-only. Use separate domestic methods.");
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
    for (const range of preset.provisionalLength?.ranges || []) {
      if (range.to < range.from || (range.to - range.from) / range.step > 100) {
        error(sharedPresets, `products.${id}.provisionalLength.ranges`, "Use an increasing range with at most 101 options.");
      }
    }
  }
  if (errors.length) throw new ContentError(errors.join("\n"));

  const byOrder = (a, b) => (a.displayOrder ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? Number.MAX_SAFE_INTEGER) || a.file.localeCompare(b.file, "en");
  const stripFile = ({ file, ...data }) => data;
  const archivedProduct = ({ id, name, slug, legacySlugs }) => ({ id, name, slug, legacySlugs, publication: "archived" });
  const publicCollections = collections.filter((entry) => entry.publication === "published").sort(byOrder).map(stripFile);
  const publicStories = stories.filter((entry) => entry.publication === "published").sort(byOrder).map(stripFile);
  const publicProducts = products.filter((entry) => entry.publication !== "draft").sort(byOrder)
    .map((entry) => entry.publication === "archived" ? archivedProduct(entry) : stripFile(entry));
  return {
    data: { products: publicProducts, collections: publicCollections, stories: publicStories,
      world: { ...world, book: { ...world.book, paragraphs: intro.trim().split(/\r?\n\s*\r?\n/) } },
      settings: { ...settings, presets }, shipping, site, cardImagePaths: [] },
    records: { products, collections, stories, productIndex }, htmlFiles, warnings,
  };
}
