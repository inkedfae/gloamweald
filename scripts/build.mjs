import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const dist = "dist";
const problems = [];
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const statuses = new Set(["draft", "published", "archived"]);
const read = (file) => fs.readFile(file, "utf8");
const json = async (file) => JSON.parse(await read(file));
const problem = (file, field, message) => problems.push(`${file} · ${field} · ${message}`);

async function records(directory, suffix, parseRecord) {
  const result = [];
  for (const filename of (await fs.readdir(directory)).sort()) {
    if (!filename.endsWith(suffix)) continue;
    const file = path.join(directory, filename);
    try {
      const value = await parseRecord(file);
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a record.");
      const record = { ...value, publication: value.publication ?? "draft", file };
      if (!idPattern.test(record.id || "")) problem(file, "id", "Use lowercase letters, digits and hyphens.");
      if (!statuses.has(record.publication)) problem(file, "publication", 'Use "draft", "published" or "archived".');
      result.push(record);
    } catch (error) {
      problem(file, "content", error.message);
    }
  }
  return result;
}

async function storyRecord(file) {
  const document = await read(file);
  const sections = document.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!sections) throw new Error("The story needs a metadata block surrounded by --- and a story body.");
  return { ...parse(sections[1]), lore: sections[2].trim() };
}

function unique(records) {
  const ids = new Map();
  for (const record of records) {
    if (ids.has(record.id)) problem(record.file, "id", `Already used in ${ids.get(record.id).file}.`);
    ids.set(record.id, record);
  }
  return ids;
}

function reserveRoute(routes, file, field, route) {
  if (routes.has(route)) problem(file, field, `URL "${route}" already belongs to ${routes.get(route)}.`);
  else routes.set(route, file);
}

async function validateImages(record, value = record, field = "") {
  if (typeof value === "string" && /(^|\.)image$|\.src$/.test(field) && value &&
      (!value.startsWith("assets/images/") || value.includes("..") || !await fs.stat(value).then((stat) => stat.isFile()).catch(() => false))) {
    problem(record.file, field, `Image "${value}" does not exist under assets/images/.`);
  }
  if (Array.isArray(value) && /(^|\.)images$/.test(field)) {
    for (const [index, image] of value.entries()) {
      if (!image?.src || !image?.alt?.trim()) problem(record.file, `${field}[${index}]`, "Supply an image path and alt text.");
    }
  }
  if (value && typeof value === "object") {
    await Promise.all(Object.entries(value).map(([name, item]) => validateImages(record, item, field ? `${field}.${name}` : name)));
  }
}

const [products, collections, stories, settings, site, world, shipping, intro] = await Promise.all([
  records("content/products", ".json", json),
  records("content/collections", ".json", json),
  records("content/stories", ".md", storyRecord),
  json("content/settings/catalogue.json"),
  json("content/settings/site.json"),
  json("content/settings/world.json"),
  json("content/settings/shipping.json"),
  read("content/settings/world-introduction.md"),
]);
const productsById = unique(products);
const collectionsById = unique(collections);
const storiesById = unique(stories);
const htmlFiles = (await fs.readdir(".")).filter((file) => file.endsWith(".html"));
const routes = new Map(htmlFiles.map((file) => [file.toLowerCase(), file]));
for (const entry of collections) {
  if (!entry.name?.trim()) problem(entry.file, "name", "Enter a collection name.");
  if (!entry.description?.trim()) problem(entry.file, "description", "Enter a description for the collection page.");
  entry.url ??= `collection-${entry.id}.html`;
  if (!/^collection-[a-z0-9-]+\.html$/.test(entry.url)) problem(entry.file, "url", "Use collection-name.html.");
  reserveRoute(routes, entry.file, "url", entry.url.toLowerCase());
  if (entry.theme && !idPattern.test(entry.theme)) problem(entry.file, "theme", "Use an existing theme name or leave this field empty.");
  if (entry.lore?.paragraphs && !Array.isArray(entry.lore.paragraphs)) problem(entry.file, "lore.paragraphs", "Use an array of paragraphs.");
}
for (const entry of stories) {
  if (!entry.title?.trim()) problem(entry.file, "title", "Enter a story title.");
  if (!entry.lore?.trim()) problem(entry.file, "story", "Add the story below the metadata.");
  if (entry.category && !world.categories.includes(entry.category)) problem(entry.file, "category", "Choose a category from content/settings/world.json.");
  if (entry.category && !entry.excerpt?.trim()) problem(entry.file, "excerpt", "Add a short blurb for the Weald card.");
  if (entry.collectionId && !collectionsById.has(entry.collectionId)) problem(entry.file, "collectionId", `Unknown collection "${entry.collectionId}".`);
}
for (const entry of products) {
  const {file, publication, id, collection, legacySlugs, storyIds, lengthPrices} = entry;
  if (!entry.name?.trim()) problem(file, "name", "Enter a product name.");
  if (!Object.hasOwn(settings.types, entry.type || "")) problem(file, "type", `Unknown product type "${entry.type}".`);
  if (typeof entry.orderable !== "boolean" && entry.orderable !== undefined) problem(file, "orderable", "Use true or false.");
  if (collection && !collectionsById.has(collection)) problem(file, "collection", `Unknown collection "${collection}".`);
  for (const [key, values] of [["legacySlugs", legacySlugs], ["storyIds", storyIds]]) {
    if (values !== undefined && !Array.isArray(values)) problem(file, key, "Use an array of IDs.");
  }
  const aliases = Array.isArray(legacySlugs) ? legacySlugs : [];
  for (const [field, slug] of [["slug", entry.slug ?? id], ...aliases.map((alias, i) => [`legacySlugs[${i}]`, alias])]) {
    if (!idPattern.test(slug || "")) problem(file, field, "Use a lowercase URL slug.");
    reserveRoute(routes, file, field, `products/${slug}`);
  }
  for (const story of Array.isArray(storyIds) ? storyIds : []) {
    if (!storiesById.has(story)) problem(file, "storyIds", `Unknown story "${story}".`);
  }
  if (lengthPrices !== undefined) {
    if (!lengthPrices || typeof lengthPrices !== "object" || Array.isArray(lengthPrices) || !Object.keys(lengthPrices).length) {
      problem(file, "lengthPrices", "Provide a map of lengths in centimetres to prices, or remove the field.");
    } else {
      for (const [length, price] of Object.entries(lengthPrices)) {
        if (!(Number(length) > 0) || !Number.isFinite(price) || price < 0) problem(file, `lengthPrices.${length}`, "Enter a positive length and a nonnegative numeric price.");
      }
      if (!Object.hasOwn(lengthPrices, entry.defaultLengthCm)) problem(file, "defaultLengthCm", "Set this to one of the listed lengths.");
    }
  }
  if (entry.orderable && publication === "published" && !lengthPrices &&
      (!Number.isFinite(entry.price?.amount) || entry.price.amount < 0)) {
    problem(file, "price.amount", "Enter a nonnegative price for a fixed-price product.");
  }
}
if (!Number.isFinite(shipping.freeStandardThreshold) || shipping.freeStandardThreshold < 0 ||
    !Number.isFinite(shipping.expressUpgrade) || shipping.expressUpgrade < 0) {
  problem("content/settings/shipping.json", "freeStandardThreshold / expressUpgrade", "Use nonnegative numeric amounts.");
}
for (const [id, method] of Object.entries(shipping.methods || {})) {
  if (!method.label || !Array.isArray(method.countries) ||
      (!method.quoteRequired && (!Number.isFinite(method.baseAmount) || method.baseAmount < 0))) {
    problem("content/settings/shipping.json", `methods.${id}`, "Supply a label, a list of countries and a valid rate.");
  }
}
await Promise.all([...products, ...collections, { ...site, file: "content/settings/site.json" }].map((entry) => validateImages(entry)));
if (problems.length) throw new Error(problems.join("\n"));

const order = (a, b) => (a.displayOrder ?? a.order ?? Number.MAX_SAFE_INTEGER) - (b.displayOrder ?? b.order ?? Number.MAX_SAFE_INTEGER);
const stripFile = ({ file, ...data }) => data;
const publicCollections = collections.filter((c) => c.publication === "published").sort(order).map(stripFile);
const publicStories = stories.filter((s) => s.publication === "published").sort(order).map(stripFile);
const images = new Set();
const publicProducts = products.filter((p) => p.publication !== "draft").sort(order).map(stripFile);
for (const product of publicProducts) {
  if (product.publication !== "published") continue;
  for (const image of product.images || []) images.add(image.src);
}
const generated = {
  products: publicProducts,
  collections: publicCollections,
  stories: publicStories,
  world: { ...world, book: { ...world.book, paragraphs: intro.trim().split(/\r?\n\s*\r?\n/) } },
  settings, shipping, site,
  cardImagePaths: process.argv.includes("--original-images") ? [] : [...images],
};
await fs.writeFile("src/catalogue-data.generated.js", "// Generated from the content directory.\nexport default " + JSON.stringify(generated) + ";\n");
const { validateProductCatalogue } = await import("../src/product-catalog.js");
for (const issue of validateProductCatalogue(products.filter((p) => p.publication === "draft").map(stripFile))) {
  const id = issue.match(/^[a-z0-9-]+/)?.[0];
  problem(productsById.get(id)?.file || "content/products", "configuration", issue);
}
if (problems.length) throw new Error(problems.join("\n"));
console.log(`Validated ${products.length} products, ${collections.length} collections and ${stories.length} stories.`);
if (process.argv.includes("--validate")) process.exit(0);

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const inline = (text) => escape(text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>");
const fill = (template, values) => template.replace(/{{(\w+)}}/g, (_, key) => values[key] ?? "");
const [header, footer, collectionTemplate] = await Promise.all(["header", "footer", "collection"].map((name) => read(`templates/${name}.html`)));
const { shippingInformationHtml } = await import("../src/shipping.js");
const headerFor = (filename) => fill(header.trim(), {
  name: escape(site.name), logo: escape(site.logo), tagline: escape(site.tagline),
  inert: filename === "weald.html" ? " inert" : "",
  links: site.navigation.map(({ url, label }) => `<a href="${escape(url)}"${filename === url ? ' aria-current="page"' : ""}>${escape(label)}</a>`).join("\n    "),
});
const footerFor = (filename) => fill(footer.trim(), {
  name: escape(site.name), description: escape(site.footerDescription), year: escape(site.copyrightYear),
  inert: filename === "weald.html" ? " inert" : "",
});
const shared = (filename) => ({
  header: headerFor(filename),
  footer: footerFor(filename),
  logo: escape(site.logo),
  contactEmail: escape(site.contactEmail),
  shippingPrices: shippingInformationHtml(escape),
});

await fs.rm(dist, { recursive: true, force: true });
await fs.mkdir(path.join(dist, "src"), { recursive: true });
for (const filename of htmlFiles) await fs.writeFile(path.join(dist, filename), fill(await read(filename), shared(filename)));
for (const collection of publicCollections) {
  const lore = collection.lore || {};
  await fs.writeFile(path.join(dist, collection.url), fill(collectionTemplate, {
    ...shared(collection.url),
    title: `${escape(collection.name)} Collection | ${escape(site.name)}`,
    description: escape(collection.description),
    theme: collection.theme ? `collection-hero--${escape(collection.theme)}` : "",
    eyebrow: `Collection ${escape(collection.number ?? "")}`.trim(),
    deck: inline(collection.deck || ""),
    lore: lore.title ? `<section class="section lore-section"><p class="lore-mark" aria-hidden="true">${escape(lore.mark)}</p>
      <div class="lore-copy"><p class="eyebrow">${inline(lore.eyebrow)}</p><h2>${inline(lore.title)}</h2>
      ${(lore.paragraphs || []).map((paragraph) => `<p>${inline(paragraph)}</p>`).join("")}</div></section>` : "",
    images: (collection.images || []).map((image) => `<img src="${escape(image.src)}" alt="${escape(image.alt)}" loading="lazy">`).join(""),
    name: escape(collection.name), id: escape(collection.id),
  }));
}
const rootFiles = (await fs.readdir(".")).filter((file) => /\.(css|js)$/.test(file) || ["_headers", "_redirects", "_routes.json"].includes(file));
for (const filename of rootFiles) await fs.copyFile(filename, path.join(dist, filename));
for (const filename of ["catalogue-data.generated.js", "product-catalog.js", "shipping.js", "world-content.js", ...((await fs.readdir("src")).filter((name) => name.startsWith("storefront-") && name.endsWith(".js")))]) {
  if (await fs.stat(`src/${filename}`).catch(() => null)) await fs.copyFile(`src/${filename}`, path.join(dist, "src", filename));
}
const sourceAssets = [JSON.stringify(generated), ...await Promise.all(
  [...htmlFiles, ...rootFiles.filter((file) => /\.(css|js)$/.test(file)), "templates/collection.html"].map(read),
)];
const publicAssets = new Set(sourceAssets.flatMap((source) => source.match(/\bassets\/images\/[\w./-]+\.(?:avif|gif|png|jpe?g|webp|svg)\b/gi) || []));
for (const src of publicAssets) {
  if (src.includes("..")) throw new Error(`Invalid public asset path "${src}".`);
  const target = path.join(dist, src);
  await fs.mkdir(path.dirname(target), {recursive: true});
  await fs.copyFile(src, target);
}

if (!process.argv.includes("--original-images")) {
  const { default: sharp } = await import("sharp");
  const paths = [...images];
  while (paths.length) {
    await Promise.all(paths.splice(0, 4).map(async (src) => {
      const target = path.join(dist, src);
      for (const width of [320, 640, 960]) {
        await sharp(target).autoOrient().resize({ width, withoutEnlargement: true }).keepIccProfile().webp({ quality: 92 }).toFile(`${target}.card-${width}.webp`);
      }
    }));
  }
}
console.log(`Built ${dist}/.`);
