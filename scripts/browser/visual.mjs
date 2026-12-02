import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { browserContext, openPreview, viewports } from "./preview.mjs";

async function capture(source, output) {
  const { GLOAMWEALD_PRODUCTS: products, GLOAMWEALD_ARCHIVED_PRODUCTS: archived } =
    await import(pathToFileURL(path.resolve(source, "src/product-catalog.js")));
  const productRoutes = (items) => items.flatMap((product) => [product.slug || product.id, ...(product.legacySlugs || [])]
    .map((slug) => ["/products/" + slug, "product-" + slug]));
  const routes = [
    ...((await fs.readdir(source)).filter((file) => file.endsWith(".html")).map((file) => ["/" + file, file.slice(0, -5)])),
    ...productRoutes([...products, ...archived]),
    ...[...new Set(products.map(({ type }) => type))].map((type) => ["/types/" + type, "type-" + type]),
    ["/shop.html", "shop-filter"], ["/shop.html", "shop-hover"], ["/shop.html", "gallery"],
    ["/weald.html", "weald-reveal"], ["/weald.html", "weald-story"], ["/weald.html", "weald-book"],
  ];
  for (const story of await fs.readdir(path.join(source, "stories")).catch(() => [])) {
    routes.push(["/stories/" + story.replace(/\.html$/, ""), "story-" + story.replace(/\.html$/, "")]);
  }
  const preview = await openPreview(source);
  try {
    for (const { name: device, width, height } of viewports) {
      const context = await browserContext(preview, {
        viewport: { width, height }, deviceScaleFactor: 1, hasTouch: device !== "desktop", reducedMotion: "reduce",
      });
      const target = path.join(output, device);
      await fs.mkdir(target, { recursive: true });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (const [route, state] of routes) {
        await page.goto(preview.origin + route);
        await page.locator("[data-cart-link]").waitFor({ state: "attached" });
        if (state === "shop-filter") await page.locator("#shop-search").fill("Functional Wallet Chain");
        if (state === "shop-hover" && device === "desktop") await page.locator(".product-photo").first().hover();
        if (state === "gallery") await page.locator(".product-photo").first().click();
        if (state.startsWith("weald-")) {
          await page.locator(".weald-cover__reveal button").click();
          if (state === "weald-story") await page.locator(".tale-card").filter({ hasText: "The bone chain" }).click();
          if (state === "weald-book") await page.locator('[data-weald-book-turn="1"]').click();
        }
        await page.evaluate(async () => {
          await document.fonts.ready;
          const visible = [...document.images].filter((image) => {
            const rect = image.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth;
          });
          await Promise.race([Promise.allSettled(visible.map((image) => image.decode())), new Promise((done) => setTimeout(done, 1000))]);
        });
        await page.screenshot({ path: path.join(target, state + ".png"), animations: "disabled",
          fullPage: !["shop", "shop-filter", "shop-hover", "gallery", "weald-story", "weald-book"].includes(state) && !state.startsWith("type-") });
        const main = await page.locator("main").innerText();
        await fs.writeFile(path.join(target, state + ".txt"), main);
        if (errors.length) throw new Error(route + " · " + errors.join("\n"));
      }
      await context.close();
      console.log(device + " · " + routes.length + " captures");
    }
  } finally {
    await preview.close();
  }
}

async function compare(baseline, target) {
  const results = [];
  for (const { name } of viewports) {
    for (const file of (await fs.readdir(path.join(baseline, name))).filter((entry) => entry.endsWith(".png"))) {
      const before = path.join(baseline, name, file);
      const after = path.join(target, name, file);
      const readCurrent = await fs.readFile(after).catch(() => null);
      if (!readCurrent) {
        results.push({ viewport: name, file, missing: true });
        continue;
      }
      const a = PNG.sync.read(await fs.readFile(before));
      const b = PNG.sync.read(readCurrent);
      const size = a.width === b.width && a.height === b.height;
      const text = (await fs.readFile(before.replace(/\.png$/, ".txt"), "utf8")) === (await fs.readFile(after.replace(/\.png$/, ".txt"), "utf8"));
      const percent = size ? 100 * pixelmatch(a.data, b.data, null, a.width, a.height, { threshold: 0.12 }) / (a.width * a.height) : null;
      if (!size || !text || percent) results.push({ viewport: name, file, size, text, percent });
    }
  }
  console.log(JSON.stringify(results, null, 2));
  if (results.some(({ missing, size, text, percent }) => missing || !size || !text || percent > 1)) process.exitCode = 1;
}

const [command, first, second] = process.argv.slice(2);
if (command === "capture" && first && second) await capture(first, second);
else if (command === "compare" && first && second) await compare(first, second);
else throw new Error("Use capture <built site> <screenshots directory> or compare <baseline directory> <new directory>.");
