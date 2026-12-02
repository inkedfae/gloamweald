import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const source = process.cwd();

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "gloamweald-content-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const files = (await fs.readdir(source)).filter((name) => /\.html$|\.css$|\.js$|^_/.test(name));
  for (const name of ["content", "scripts", "src", "templates", "assets", "schemas", "package.json", ...files]) {
    await fs.cp(path.join(source, name), path.join(root, name), { recursive: true });
  }
  await fs.symlink(path.join(source, "node_modules"), path.join(root, "node_modules"), "junction");
  const edit = async (file, update) => {
    const filename = path.join(root, file);
    const old = JSON.parse(await fs.readFile(filename, "utf8"));
    await fs.writeFile(filename, JSON.stringify(update(old), null, 2));
  };
  const write = (file, data) => fs.writeFile(path.join(root, file), typeof data === "string" ? data : JSON.stringify(data, null, 2));
  const run = (...options) => spawnSync(process.execPath, ["scripts/build.mjs", ...options], { encoding: "utf8", cwd: root });
  const output = (file) => fs.readFile(path.join(root, "dist", file), "utf8");
  return { root, edit, write, run, output };
}

test("ordinary edits publish from content files and invalid changes retain the last successful output", async (t) => {
  const { root, edit, write, run, output } = await fixture(t);
  const file = "content/products/test-celestial-earrings.json";
  const sample = { id: "test-celestial-earrings", name: "Celestial earrings", type: "earrings", orderable: true, price: { amount: 32.50 } };
  await write(file, { id: sample.id });
  let result = run("--original-images");
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(await output("src/catalogue-data.js"), /test-celestial-earrings/);

  await edit("content/settings/catalogue.json", (data) => {
    data.types["test-accessories"] = { slug: "test-accessories", label: "New category", title: "New category" };
    data.components.test = { label: "Test component" };
    return data;
  });
  await edit("content/settings/shipping.json", (data) => {
    data.methods["au-standard"].baseAmount = 12.95;
    return data;
  });
  await edit("content/settings/site.json", (data) => ({ ...data, tagline: "A current test tagline" }));
  await write("content/collections/test-lunar.json", {
    id: "test-lunar", publication: "published", name: "Lunar", description: "A collection", lore: { markdown: "test-lunar.md" },
  });
  await write("content/collections/test-lunar.md", "A **new** paragraph.\n");
  await write("content/stories/test-moon.md", "---\nid: test-moon\npublication: published\ntitle: Moon\ncategory: Place\ncollectionId: test-lunar\n---\n# Heading\n\nA [safe link](https://example.test).\n\n<script>invalid()</script>\n");
  await sharp({ create: { width: 200, height: 160, channels: 3, background: "#444" } })
    .jpeg().toFile(path.join(root, "assets/images/Éarring photo.jpg"));
  const commercial = { ...sample, publication: "published", slug: "new-earrings", legacySlugs: [sample.id],
    type: "test-accessories", components: ["test"], collection: "test-lunar", storyIds: ["test-moon"],
    images: [{ src: "assets/images/Éarring photo.jpg", alt: "Ear jewellery" }],
    pendantOptions: { disk: { label: "Disk" }, star: { label: "Star", priceDelta: 2 } },
    customisation: { pendant: { enabled: true, includedOptionId: "disk", allowedOptionIds: ["disk", "star"] } },
  };
  await write(file, commercial);
  result = run();
  assert.equal(result.status, 0, result.stderr);
  const published = await output("src/catalogue-data.js");
  assert.match(published, /Celestial earrings/);
  assert.match(published, /"assets\/images\/Éarring photo\.jpg":\[200\]/);
  assert.equal((await sharp(path.join(root, "dist/assets/images/Éarring photo.jpg.card-200.webp")).metadata()).width, 200);
  assert.match(await output("cart.html"), /12\.95/);
  assert.match(await output("index.html"), /A current test tagline/);
  assert.match(await output("collection-test-lunar.html"), /A <strong>new<\/strong> paragraph/);
  assert.match(published, /Heading/);
  const publishedData = JSON.parse(published.split("export default ")[1].trim().slice(0, -1));
  assert.doesNotMatch(publishedData.stories.find((story) => story.id === "test-moon").loreHtml, /<script>invalid/);

  for (const [bad, expected] of [
    [{ oderable: true }, /oderable/],
    [{ name: 3 }, /name · Enter a value of type string/],
    [{ price: { amount: 2.999 } }, /price.amount/],
    [{ lengthPrices: { 19: 20, "19.0": 22 }, defaultLengthCm: 19 }, /same length/],
    [{ storyIds: ["nonexistent"] }, /storyIds.*does not exist/],
    [{ images: [{ src: "assets/images/missing.jpg", alt: "Missing" }] }, /images\.0\.src/],
    [{ preset: "unknown-preset" }, /preset.*Unknown preset/],
    [{ includedClaspId: "nonexistent" }, /included clasp|unknown clasp/i],
  ]) {
    await write(file, { ...commercial, ...bad });
    result = run("--original-images");
    assert.notEqual(result.status, 0, JSON.stringify(bad));
    assert.match(result.stderr, expected);
    assert.equal(await output("src/catalogue-data.js"), published);
  }

  await write(file, { ...commercial, publication: "archived" });
  result = run("--original-images");
  assert.equal(result.status, 0, result.stderr);
  const data = (await import(pathToFileURL(path.join(root, "dist/src/catalogue-data.js")))).default;
  assert.deepEqual(data.products.find((p) => p.id === sample.id), {
    id: sample.id, name: sample.name, slug: "new-earrings", legacySlugs: [sample.id], publication: "archived",
  });
  assert.ok(data.stories.some((story) => story.id === "test-moon"));
  await assert.rejects(fs.stat(path.join(root, "dist/assets/images/Éarring photo.jpg")));
  await write(file, commercial);
  assert.equal(run("--original-images").status, 0);
  assert.match(await output("src/catalogue-data.js"), /Celestial earrings/);
});
