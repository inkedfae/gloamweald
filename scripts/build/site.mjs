import fs from "node:fs/promises";
import path from "node:path";


export const PUBLIC_SCRIPTS = ["script.js", "checkout.js", "preview-config.js", "site-shell.js", "weald.js"];
export const PUBLIC_STYLES = ["style.css", "layout.css", "lore.css", "weald.css", "checkout.css", "home.css"];

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const inline = (text) => escape(text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>");
const fill = (template, values) => template.replace(/{{(\w+)}}/g, (_, key) => values[key] ?? "");
const read = (file) => fs.readFile(file, "utf8");

export async function renderSite(directory, content, shippingInformationHtml) {
  const { data, htmlFiles } = content;
  const { site } = data;
  const [header, footer, collectionTemplate] = await Promise.all(["header", "footer", "collection"].map((name) => read(`templates/${name}.html`)));
  const common = (filename) => ({
    header: fill(header.trim(), {
      name: escape(site.name), logo: escape(site.logo), tagline: escape(site.tagline),
      inert: filename === "weald.html" ? " inert" : "",
      links: site.navigation.map(({ url, label }) => `<a href="${escape(url)}"${filename === url ? ' aria-current="page"' : ""}>${escape(label)}</a>`).join("\n    "),
    }),
    footer: fill(footer.trim(), {
      name: escape(site.name), description: escape(site.footerDescription), year: escape(site.copyrightYear),
      inert: filename === "weald.html" ? " inert" : "",
    }),
    logo: escape(site.logo),
    contactEmail: escape(site.contactEmail),
    shippingPrices: shippingInformationHtml(escape),
  });
  for (const filename of htmlFiles) await fs.writeFile(path.join(directory, filename), fill(await read(filename), common(filename)));
  for (const collection of data.collections) {
    const lore = collection.lore || {};
    await fs.writeFile(path.join(directory, collection.url), fill(collectionTemplate, {
      ...common(collection.url),
      title: `${escape(collection.name)} Collection | ${escape(site.name)}`,
      description: escape(collection.description),
      theme: collection.theme ? `collection-hero--${escape(collection.theme)}` : "",
      eyebrow: `Collection ${escape(collection.number ?? "")}`.trim(),
      deck: inline(collection.deck || ""),
      lore: lore.title || collection.loreHtml ? `<section class="section lore-section"><p class="lore-mark" aria-hidden="true">${escape(lore.mark)}</p>
        <div class="lore-copy"><p class="eyebrow">${inline(lore.eyebrow)}</p>${lore.title ? `<h2>${inline(lore.title)}</h2>` : ""}
        ${collection.loreHtml || (lore.paragraphs || []).map((paragraph) => `<p>${inline(paragraph)}</p>`).join("")}</div></section>` : "",
      images: (collection.images || []).map((image) => `<img src="${escape(image.src)}" alt="${escape(image.alt)}" loading="lazy">`).join(""),
      name: escape(collection.name), id: escape(collection.id),
    }));
  }
}
