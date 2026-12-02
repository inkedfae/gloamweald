import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { ContentError } from "./content.mjs";

const assetRoot = path.resolve("assets/images");
const mediaExtension = /\.(?:avif|gif|ico|png|jpe?g|webp|svg)$/i;

export function imageReferences(value, property = "", result = []) {
  if (typeof value === "string") {
    if (/(?:^|\.)(?:image|logo|src)$/.test(property) && value) result.push({ path: value, field: property });
    if (/(?:^|\.)loreHtml$/.test(property)) {
      for (const match of value.matchAll(/<img src="\/?(assets\/images\/[^"?#]+)"/g)) {
        try {
          result.push({ path: decodeURIComponent(match[1].replaceAll("&amp;", "&")), field: property });
        } catch {
          result.push({ path: match[1], field: property });
        }
      }
    }
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) imageReferences(item, property ? `${property}.${key}` : key, result);
  }
  return result;
}

async function verifyImage(filename) {
  if (!filename.startsWith("assets/images/") || filename.split("/").some((part) => !part || part === "." || part === "..") ||
      /[\\\x00-\x1f]/.test(filename) || !mediaExtension.test(filename)) return false;
  const actual = await fs.realpath(filename).catch(() => "");
  if (!actual.startsWith(assetRoot + path.sep)) return false;
  const stat = await fs.stat(actual).catch(() => null);
  return Boolean(stat?.isFile());
}

export async function validateAssetReferences(records, { settings, site }) {
  const findings = [];
  const valid = new Map();
  for (const entry of [...records.products, ...records.collections, ...records.stories,
    { ...settings, file: "content/settings/catalogue.json" }, { ...site, file: "content/settings/site.json" }]) {
    for (const { path: filename, field } of imageReferences(entry)) {
      if (!valid.has(filename)) valid.set(filename, await verifyImage(filename));
      if (!valid.get(filename)) findings.push(`${entry.file} · ${field} · Image "${filename}" is missing or outside assets/images/.`);
    }
  }
  if (findings.length) throw new ContentError(findings.join("\n"));
}

export async function publishAssets(directory, content, sourceFiles, optimise) {
  const paths = new Set(imageReferences({
    ...content.data, // Collection and product records already exclude drafts and minimise archives.
  }).map((image) => image.path));
  for (const file of sourceFiles) {
    const text = await fs.readFile(file, "utf8");
    const pattern = file.endsWith(".css")
      ? /url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/g
      : /(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)')/g;
    for (const match of text.matchAll(pattern)) {
      const raw = (match[1] || match[2] || match[3] || "").replace(/^\//, "");
      if (raw.startsWith("assets/images/")) paths.add(raw);
    }
  }
  for (const filename of paths) {
    if (!await verifyImage(filename)) throw new ContentError(`Assets · ${filename} · Image missing or outside assets/images/.`);
    const target = path.join(directory, filename);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(filename, target);
  }
  if (!optimise) return {};

  const cardImages = new Set(content.data.products.filter((product) => product.publication === "published")
    .flatMap((product) => (product.images || []).map((image) => image.src)));
  const widthsByImage = {};
  const cache = ".cache/card-images";
  await fs.mkdir(cache, { recursive: true });
  for (const filename of cardImages) {
    const source = await fs.readFile(filename);
    const metadata = await sharp(source).metadata();
    const naturalWidth = metadata.autoOrient?.width ?? metadata.width;
    if (!naturalWidth || metadata.pages > 1) continue;
    const widths = [...new Set([320, 640, 960].map((width) => Math.min(width, naturalWidth)))];
    const hash = createHash("sha256").update(source).update(`webp-92-icc-auto-orient-${sharp.versions.sharp}`).digest("hex");
    for (const width of widths) {
      const cached = path.join(cache, `${hash}-${width}.webp`);
      if (!await fs.stat(cached).catch(() => null)) {
        const temporary = `${cached}.${process.pid}.tmp`;
        await sharp(source).autoOrient().resize({ width }).keepIccProfile().webp({ quality: 92 }).toFile(temporary);
        await fs.rename(temporary, cached);
      }
      await fs.copyFile(cached, path.join(directory, `${filename}.card-${width}.webp`));
    }
    widthsByImage[filename] = widths;
  }
  return widthsByImage;
}
