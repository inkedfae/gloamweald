import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

import { buildFixture } from "./build-fixture.mjs";
import { generateLengthPrices } from "./build/length-pricing.mjs";

test("per-centimetre pricing rounds the full amount once and keeps final price overrides", () => {
  const rule = { method: "per-cm", minLengthCm: 14, maxLengthCm: 14.3, stepCm: 0.1,
    presetLengths: [14.3, 14], defaultLengthCm: 14, referenceLengthCm: 14.1,
    referenceRetail: 20.049, ratePerCm: 0.01, roundTo: 0.10, priceOverrides: { "14.3": 20.07 } };
  assert.deepEqual(generateLengthPrices(rule), {
    lengthPrices: { 14: 20, "14.1": 20, "14.2": 20.10, "14.3": 20.07 },
    presetLengths: [14.3, 14], defaultLengthCm: 14,
  });
  assert.throws(() => generateLengthPrices({ ...rule, priceOverrides: { "14": 21, "14.0": 22 } }), /Two overrides/);
  assert.throws(() => generateLengthPrices({ ...rule, presetLengths: [14.25] }), /not in the generated range/);
  assert.throws(() => generateLengthPrices({ ...rule, defaultLengthCm: 14.2 }), /preset sizes/);
  assert.throws(() => generateLengthPrices({ ...rule, maxLengthCm: 14.35 }), /land exactly/);
  assert.throws(() => generateLengthPrices({ ...rule, minLengthCm: 1, maxLengthCm: 999 }), /250 sizes/);
  assert.throws(() => generateLengthPrices({ ...rule, referenceRetail: 0 }), /must have a retail price/);
});

test("ordinary edits publish from content files and invalid changes retain the last successful output", async (t) => {
  const { root, edit, write, run, output, dispose } = await buildFixture();
  t.after(dispose);
  const file = "content/products/test-celestial-earrings.json";
  const sample = { id: "test-celestial-earrings", name: "Celestial earrings", type: "earrings", orderable: true, price: { amount: 32.50 } };
  await write(file, { id: sample.id });
  await write("private-draft.html", "This page is outside the public allowlist.");
  await write("src/storefront-private.js", "// This module is outside the public allowlist.");
  await write(".env", "TEST_ONLY=private-fixture");
  let result = run("--original-images");
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(await output("src/catalogue-data.js"), /test-celestial-earrings/);
  for (const file of ["private-draft.html", "src/storefront-private.js", ".env"]) await assert.rejects(output(file), { code: "ENOENT" });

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

test("resolved option combinations, shipping roles and interrupted publication are validated", async (t) => {
  const { root, edit, write, run, output, dispose } = await buildFixture();
  t.after(dispose);
  const product = "content/products/fixture-pricing.json";
  const repeatFile = "content/products/fixture-repeats.json";
  const repeat = {
    id: "fixture-repeats", name: "Fixture repeats", publication: "published", orderable: true, type: "bracelets",
    lengthPricing: {
      method: "per-repeat", presetCounts: [10, 13, 16], defaultCount: 13, minCount: 10, maxCount: 16,
      referenceCount: 12, referenceLengthCm: 18.4, lengthPerRepeatCm: 0.8, referenceRetail: 64.93,
      ratePerRepeat: 1.27, roundTo: 0.50, priceOverrides: { 14: 68.11 }, sameLengthClaspIds: ["fixture-matched"],
      estimatedClaspOffsetsCm: { "fixture-alt": -1.25 },
    },
    includedClaspId: "fixture-standard",
    claspOptions: {
      "fixture-standard": { name: "Standard clasp" },
      "fixture-alt": { name: "Unmeasured clasp" },
      "fixture-matched": { name: "Measured clasp" },
    },
    alternativeClasps: {
      "fixture-alt": { priceDelta: 1.25 },
      "fixture-matched": { priceDelta: 2.50 },
    },
    pendantOptions: { medallion: { name: "Medallion", priceDelta: 3.75 } },
    customisation: { pendant: { enabled: true, includedOptionId: "none", allowedOptionIds: ["none", "medallion"] } },
  };
  const ordinary = { id: "fixture-pricing", name: "Fixture pricing", publication: "published", orderable: true,
    type: "necklaces", price: { amount: 20 }, includedClaspId: "fixture-standard",
    claspOptions: { "fixture-standard": { name: "Fixture clasp" }, "fixture-alt": { name: "Unusual clasp" } },
    alternativeClasps: { "fixture-alt": { priceDelta: -5 } },
  };
  await write(product, ordinary);
  await write(repeatFile, repeat);
  await write("content/products/fixture-sized.json", {
    id: "fixture-sized", name: "Fixture sized", publication: "published", orderable: true, type: "bracelets",
    preset: "standard-bracelet", presetLengths: [19, 21],
    lengthPrices: { 19: 23, 20.5: 23.5, 21: 24 }, defaultLengthCm: 19,
  });
  let result = run("--original-images");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /fixture-pricing.json · images/);
  assert.match(result.stderr, /fixture-repeats.json · lengthPricing · Measure the finished length separately with clasp "fixture-alt"/);
  assert.doesNotMatch(result.stderr, /Measure the finished length separately with clasp "fixture-matched"/);
  const catalogue = await import(pathToFileURL(path.join(root, "dist/src/product-catalog.js")));
  const data = (await import(pathToFileURL(path.join(root, "dist/src/catalogue-data.js")))).default;
  const repeatData = data.products.find(({ id }) => id === "fixture-repeats");
  assert.deepEqual(repeatData.lengthPrices, { 16.8: 62.50, 17.6: 63.50, 18.4: 65, 19.2: 66, 20: 68.11, 20.8: 68.50, 21.6: 70 });
  assert.deepEqual(repeatData.presetLengths, [16.8, 19.2, 21.6]);
  assert.equal(repeatData.defaultLengthCm, 19.2);
  assert.equal(Object.hasOwn(repeatData, "lengthPricing"), false);
  const repeatProduct = catalogue.productById("fixture-repeats");
  assert.equal(catalogue.productDisplayPrice(repeatProduct), "$62.50–$70 AUD");
  assert.equal(catalogue.normaliseProductConfiguration(repeatProduct).length.repeatCount, 13);
  assert.throws(() => catalogue.normaliseProductConfiguration(repeatProduct, { length: 18.8 }), /valid finished length/);
  const { normaliseOrder } = await import(pathToFileURL(path.join(root, "src/checkout-order.js")));
  const checkout = normaliseOrder({
    customer: { name: "Fixture", email: "fixture@example.test", address1: "1 Test Street", city: "Brisbane", state: "QLD", postcode: "4000", country: "AU" },
    items: [20, { value: 20, retailPrice: 0.01, estimatedFinishedCm: 99 }].map((length) => ({ productId: repeatData.id, price: 0.01,
      selections: { length, clasp: "fixture-alt", pendant: "medallion" } })),
  });
  assert.equal(checkout.items.length, 1);
  assert.equal(checkout.items[0].quantity, 2);
  assert.equal(checkout.items[0].unitAmount, 73.11);
  assert.deepEqual(checkout.items[0].selections.length, { value: 20, label: "20 cm", repeatCount: 14, retailPrice: 68.11, estimatedFinishedCm: 18.75 });
  assert.equal(checkout.items[0].selections.clasp.needsLengthMeasurement, true);
  assert.match(checkout.items[0].name, /~18\.8 cm \(with alternative clasp\)/);
  assert.match(checkout.items[0].name, /Confirm finished length/);
  assert.equal(catalogue.normaliseProductConfiguration(repeatProduct, { length: 20 }).length.estimatedFinishedCm, undefined);
  const sized = catalogue.productById("fixture-sized");
  assert.equal(catalogue.configuredUnitAmount(sized,
    catalogue.normaliseProductConfiguration(sized, { length: 20.5 })), 23.5);
  assert.throws(() => catalogue.normaliseProductConfiguration(sized, { length: 21, extender: 3 }), /Extenders are no longer available/);
  const necklace = catalogue.productById("fixture-pricing");
  assert.throws(() => catalogue.normaliseProductConfiguration(necklace,
    { extender: { selected: true, value: 5 } }), /Extenders are no longer available/);
  const ordinaryCart = catalogue.configuredCartLine({ productId: necklace.id, selections: { extender: { selected: false } } });
  assert.equal(ordinaryCart.key, "fixture-pricing|length:|clasp:fixture-standard|pendant:|no-extender");
  assert.equal(Object.hasOwn(ordinaryCart.selections, "extender"), false);
  const previousOutput = await output("index.html");
  await fs.rename(path.join(root, "dist"), path.join(root, ".gloamweald-build-previous"));
  await write(".gloamweald-build-lock", "2147483646");
  await write(product, { ...ordinary, alternativeClasps: { "fixture-alt": { priceDelta: -30 } } });
  result = run("--original-images");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /fixture-alt.*invalid price/);
  assert.equal(await output("index.html"), previousOutput);

  await write(product, ordinary);
  for (const [changes, message] of [
    [{ lengthPricing: { ...repeat.lengthPricing, minCount: 10.5 } }, /minCount.*integer/],
    [{ lengthPricing: { ...repeat.lengthPricing, lengthPerRepeatCm: 0.0005 } }, /lengthPerRepeatCm.*0.001/],
    [{ lengthPricing: { ...repeat.lengthPricing, referenceLengthCm: 0.8 } }, /finished length between 0 and 1000/],
    [{ lengthPricing: { ...repeat.lengthPricing, sameLengthClaspIds: ["missing"] } }, /Choose an offered alternative clasp/],
    [{ lengthPricing: { ...repeat.lengthPricing, estimatedClaspOffsetsCm: { "fixture-standard": -1 } } }, /Choose an offered alternative clasp/],
    [{ lengthPricing: { ...repeat.lengthPricing, estimatedClaspOffsetsCm: { "fixture-alt": -17 } } }, /The estimate for 16.8 cm must be between 0 and 1000 cm/],
    [{ lengthPricing: { ...repeat.lengthPricing, sameLengthClaspIds: ["fixture-alt"] } }, /Choose either a measured match or an estimate/],
    [{ lengthPrices: { 19: 23 }, defaultLengthCm: 19 }, /Remove lengthPrices when using a pricing rule/],
  ]) {
    await write(repeatFile, { ...repeat, ...changes });
    result = run("--validate");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
  }
  await write(repeatFile, repeat);

  for (const [overrides, message] of [
    [{ preset: "standard-bracelet", useStandardLengths: true, lengthPrices: { "19": 20 }, defaultLengthCm: 19 }, /useStandardLengths/],
    [{ alternativeClasps: undefined, includedClaspId: undefined, customisation: { clasp: { enabled: true,
      includedOptionId: "fixture-standard", allowedOptionIds: ["fixture-standard"], optionOverrides: { "fixture-alt": { priceDelta: 2 } } } } },
      /Offer this option before overriding/],
    [{ customisation: { extender: { enabled: true } } }, /customisation\.extender/],
    [{ price: undefined, lengthPrices: { "19": 20 }, defaultLengthCm: 20 }, /Choose one of the listed lengths/],
    [{ price: undefined, lengthPrices: { 19: 20 }, presetLengths: [19, 20], defaultLengthCm: 19 }, /Add a price for 20 cm/],
    [{ price: undefined, lengthPrices: { 19: 20, 21: 22 }, presetLengths: [19], defaultLengthCm: 21 }, /Choose one of the presetLengths/],
  ]) {
    await write(product, { ...ordinary, ...overrides });
    result = run("--validate");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
  }

  await write(product, { ...ordinary, publication: "archived", images: [{ src: "assets/images/retired.jpg", alt: "Retired" }] });
  result = run("--original-images");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /retired.jpg.*missing/);
  await write(product, { ...ordinary, publication: "published", images: [{ src: "assets/images/retired.jpg", alt: "Retired" }] });
  assert.notEqual(run("--validate").status, 0);
  await write(product, ordinary);
  await edit("content/settings/product-presets.json", (data) => {
    data.products["standard-bracelet"].provisionalLength.ranges.push({ from: 19, to: 19.5, step: 0.5 });
    return data;
  });
  result = run("--validate");
  assert.match(result.stderr, /Duplicate effective length 19/);
  await edit("content/settings/shipping.json", (data) => {
    data.methods["au-express"].thresholdRate = 0;
    return data;
  });
  result = run("--validate");
  assert.match(result.stderr, /positive express upgrade/);
});
