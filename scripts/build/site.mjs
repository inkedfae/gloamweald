import { assetUrl } from "../../src/asset-paths.js";
import fs from "node:fs/promises";
import path from "node:path";

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const inline = (text) => escape(text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>");
const fill = (template, values) => template.replace(/{{(\w+)}}/g, (_, key) => values[key] ?? "");
const read = (file) => fs.readFile(file, "utf8");

const indexedPages = { "index.html": "/", "shop.html": "/shop", "weald.html": "/weald",
  "about.html": "/about", "care.html": "/care", "contact.html": "/contact" };

function pageMetadata(html, { title, description, canonical, image, structuredData, noIndex = false }) {
  if (title) html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escape(title)}</title>`);
  if (description) html = html.replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${escape(description)}" />`);
  const metadata = [
    canonical && `<link rel="canonical" href="${escape(canonical)}" />`,
    canonical && `<meta property="og:url" content="${escape(canonical)}" />`,
    title && `<meta property="og:title" content="${escape(title)}" />`,
    description && `<meta property="og:description" content="${escape(description)}" />`,
    image && `<meta property="og:image" content="${escape(image)}" />`,
    noIndex && '<meta name="robots" content="noindex" />',
    structuredData && `<script type="application/ld+json">${JSON.stringify(structuredData).replaceAll("<", "\\u003c")}</script>`,
  ].filter(Boolean).join("\n  ");
  return html.replace("</head>", () => `  ${metadata}\n</head>`);
}

function fallback(html, body) {
  return html.replace(/<section class="section product-not-found">[\s\S]*?<\/section>/, () =>
    `<noscript>\n${body}\n    </noscript>`);
}

function withFallbackLinks(html, marker, links) {
  if (!links.length) return html;
  return html.replace(marker, (grid) => `${grid}<noscript>${linkList(links)}</noscript>`);
}

function linkList(links) {
  return `<ul>${links.map(({ url, name }) => `<li><a href="${escape(url)}">${escape(name)}</a></li>`).join("")}</ul>`;
}

const productPath = (product) => `/products/${product.slug || product.id}`;
const storyPath = (story) => `/stories/${story.id}`;
const collectionPath = (collection) => `/${collection.url.replace(/\.html$/, "")}`;

export async function renderSite(directory, content, shippingInformationHtml, catalogue, shopFilters) {
  const { data, htmlFiles } = content;
  const { site } = data;
  const { GLOAMWEALD_PRODUCTS: liveProducts, GLOAMWEALD_ARCHIVED_PRODUCTS: archivedProducts, productDisplayPrice } = catalogue;
  const [header, footer, collectionTemplate, storyTemplate] = await Promise.all(
    ["header", "footer", "collection", "story"].map((name) => read(`templates/${name}.html`)),
  );
  const absolute = (url) => new URL(url, site.origin).href;
  const index = new Set();
  const productLinks = (products) => products.map((product) => ({ url: productPath(product), name: product.name }));
  const initialShopFilters = { shopStatus: escape(shopFilters.allPiecesLabel(liveProducts.length)) };
  for (const [name, group] of Object.entries(shopFilters.shopFilterGroups())) {
    initialShopFilters[`${name}FilterHidden`] = group.shown.size ? "" : " hidden";
    initialShopFilters[`${name}FilterOptions`] = group.values.filter((value) => group.shown.has(value)).map((value) =>
      `<button type="button" data-filter-value="${escape(value)}" aria-pressed="false">${escape(shopFilters.filterLabel({ ...group, name }, value))}</button>`).join("");
  }
  const write = (file, html) => fs.writeFile(path.join(directory, file), html);
  const publish = (url, html, metadata = {}) => {
    if (!metadata.noIndex) index.add(absolute(url));
    return pageMetadata(html, { ...metadata, canonical: absolute(url) });
  };
  const common = (filename) => ({
    header: fill(header.trim(), {
      name: escape(site.name), logo: escape(assetUrl(site.logo)), tagline: escape(site.tagline),
      inert: filename === "weald.html" ? " inert" : "",
      cartCurrent: filename === "cart.html" ? ' aria-current="page"' : "",
      links: site.navigation.map(({ url, label }) => `<a href="${escape(url)}"${filename === url ? ' aria-current="page"' : ""}>${escape(label)}</a>`).join("\n    "),
    }),
    footer: fill(footer.trim(), {
      name: escape(site.name), description: escape(site.footerDescription), year: escape(site.copyrightYear),
      inert: filename === "weald.html" ? " inert" : "",
    }),
    logo: escape(assetUrl(site.logo)),
    contactEmail: escape(site.contactEmail),
    shippingPrices: shippingInformationHtml(escape),
  });
  const pages = new Map();
  for (const filename of htmlFiles) {
    let html = fill(await read(filename), { ...common(filename), ...initialShopFilters });
    pages.set(filename, html);
    if (filename === "shop.html") {
      html = withFallbackLinks(html, /<div[^>]+data-product-grid[^>]*><\/div>/, productLinks(liveProducts));
    }
    if (filename === "weald.html") html = html.replace("</dialog>", () =>
      `<noscript>${linkList(data.stories.map((story) => ({ url: storyPath(story), name: story.title })))}</noscript></dialog>`);
    await write(filename, indexedPages[filename] ? publish(indexedPages[filename], html) : pageMetadata(html, { noIndex: true }));
  }
  for (const collection of data.collections) {
    const lore = collection.lore || {};
    const title = `${collection.name} Collection | ${site.name}`;
    const html = fill(collectionTemplate, {
      ...common(collection.url),
      title: escape(title),
      description: escape(collection.description),
      theme: collection.theme ? `collection-hero--${escape(collection.theme)}` : "",
      eyebrow: `Collection ${escape(collection.number ?? "")}`.trim(),
      deck: inline(collection.deck || ""),
      lore: lore.title || collection.loreHtml ? `<section class="section lore-section"><p class="lore-mark" aria-hidden="true">${escape(lore.mark)}</p>
        <div class="lore-copy"><p class="eyebrow">${inline(lore.eyebrow)}</p>${lore.title ? `<h2>${inline(lore.title)}</h2>` : ""}
        ${collection.loreHtml || (lore.paragraphs || []).map((paragraph) => `<p>${inline(paragraph)}</p>`).join("")}</div></section>` : "",
      images: (collection.images || []).map((image) => `<img src="${escape(assetUrl(image.src))}" alt="${escape(image.alt)}" loading="lazy">`).join(""),
      name: escape(collection.name), id: escape(collection.id),
    });
    const populated = withFallbackLinks(html, /<div[^>]+data-product-grid[^>]*><\/div>/,
      productLinks(liveProducts.filter((product) => product.collection === collection.id)));
    const metadata = { title, description: collection.description, image: collection.image && absolute(assetUrl(collection.image)) };
    await write(collection.url, publish(collectionPath(collection), populated, metadata));
    for (const alias of collection.legacyUrls || []) {
      await write(alias, publish(collectionPath(collection), populated, { ...metadata, noIndex: true }));
    }
  }
  for (const folder of ["products", "types", "stories"]) await fs.mkdir(path.join(directory, folder));
  for (const product of liveProducts) {
    const url = productPath(product);
    const title = `${product.name} | ${site.name}`;
    const image = product.images?.[0];
    const relatedStories = (product.stories || []).map((story) => ({ url: storyPath(story), name: story.title }));
    const html = fallback(pages.get("product.html"), `<section class="section product-page">
      <div class="product-page-layout">
        ${image ? `<img src="${escape(assetUrl(image.src))}" alt="${escape(image.alt)}" />` : ""}
        <div class="product-page__details">
          <h1>${escape(product.name)}</h1><p class="price">${escape(productDisplayPrice(product))}</p>
          <p>${escape(product.description)}</p>
          ${relatedStories.length ? linkList(relatedStories) : ""}
          <p>Enable JavaScript to configure and purchase this piece.</p>
          <a href="shop.html">Return to shop</a>
        </div>
      </div>
    </section>`);
    const description = product.description || `${product.name} by ${site.name}.`;
    const metadata = { title, description, image: image && absolute(assetUrl(image.src)), structuredData: {
      "@context": "https://schema.org", "@type": "Product", name: product.name, description, url: absolute(url),
      ...(image ? { image: product.images.map(({ src }) => absolute(assetUrl(src))) } : {}),
    } };
    await write(`${url.slice(1)}.html`, publish(url, html, metadata));
    for (const alias of product.legacySlugs || []) {
      await write(`products/${alias}.html`, publish(url, html, { ...metadata, noIndex: true }));
    }
  }
  const unavailable = (title, message) => `<section class="section product-not-found">
    <p class="eyebrow">Lost in the trees</p><h1>${title}</h1><p>${message}</p>
    <a class="button button--solid" href="shop.html">Return to shop</a>
  </section>`;
  for (const product of archivedProducts) {
    const url = productPath(product);
    const html = fallback(pages.get("product.html"), unavailable("This design is archived", "Browse the shop to see the current catalogue."));
    for (const slug of [product.slug || product.id, ...(product.legacySlugs || [])]) {
      await write(`products/${slug}.html`, publish(url, html, { noIndex: true }));
    }
  }
  for (const [id, type] of Object.entries(data.settings.types)) {
    const products = liveProducts.filter((product) => product.type === id);
    const url = `/types/${type.slug}`;
    const html = fallback(pages.get("type.html"), products.length ? `<section class="section shop-section">
      <h1>${escape(type.title)}</h1><p>${escape(type.description)}</p>${linkList(productLinks(products))}
    </section>` : unavailable("Product type not found", "This category is not available yet."));
    const metadata = { title: `${type.title} | ${site.name}`, description: type.description, noIndex: !products.length };
    await write(`${url.slice(1)}.html`, publish(url, html, metadata));
    if (id !== type.slug) await write(`types/${id}.html`, publish(url, html, { ...metadata, noIndex: true }));
  }
  for (const story of data.stories) {
    const url = storyPath(story);
    const title = `${story.title} | ${site.name}`;
    const collection = data.collections.find(({ id }) => id === story.collectionId);
    const links = productLinks(liveProducts.filter((product) => product.storyIds?.includes(story.id)));
    if (collection) links.unshift({ url: collectionPath(collection), name: collection.name });
    const html = fill(storyTemplate, {
      ...common(), title: escape(title), description: escape(story.excerpt), anchor: `${url}#main-content`,
      category: story.category ? `<p class="eyebrow">${escape(story.category)}</p>` : "", name: escape(story.title), story: story.loreHtml,
      relationships: links.length ? `<h2>Related pages</h2>${linkList(links)}` : "",
    });
    const metadata = { title, description: story.excerpt };
    await write(`${url.slice(1)}.html`, publish(url, html, metadata));
    for (const alias of story.legacySlugs || []) {
      await write(`stories/${alias}.html`, publish(url, html.replace(`${url}#main-content`, `/stories/${alias}#main-content`), { ...metadata, noIndex: true }));
    }
  }
  const notFound = storyTemplate.replace(/<main[\s\S]*?<\/main>/, `<main id="main-content">${unavailable("Page not found", "This path may have moved or changed name.")}</main>`);
  await write("404.html", pageMetadata(fill(notFound, { ...common(), title: `Page not found | ${escape(site.name)}`, anchor: "#main-content" }), { noIndex: true }));
  await write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...index].sort().map((url) => `  <url><loc>${escape(url)}</loc></url>`).join("\n")}\n</urlset>\n`);
  await write("robots.txt", `User-agent: *\nDisallow: /api/\nDisallow: /orders-admin\nDisallow: /cart\nDisallow: /success\nSitemap: ${absolute("/sitemap.xml")}\n`);
}
