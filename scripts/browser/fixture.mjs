import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { buildFixture } from "../build-fixture.mjs";

export async function createBrowserFixture() {
  const fixture = await buildFixture();
  try {
    for (const section of ["products", "stories", "collections"]) {
      const folder = path.join(fixture.root, "content", section);
      await fs.rm(folder, { recursive: true, force: true });
      await fs.mkdir(folder);
    }
    const site = JSON.parse(await fs.readFile(path.join(fixture.root, "content/settings/site.json"), "utf8"));
    await fixture.edit("content/settings/catalogue.json", (data) => {
      data.types["fixture-chains"] = { slug: "fixture-chains", label: "Fixture chain", title: "Fixture chains" };
      return data;
    });
    await fixture.edit("content/settings/shipping.json", (data) => ({ ...data, freeStandardThreshold: 150 }));
    await fixture.edit("content/settings/world.json", (data) => ({ ...data, categories: [...new Set([...data.categories, "Fixture"])] }));
    const oddImage = "assets/images/Éarring #1 (proof).jpg";
    const alternativeImage = "assets/images/Weâld & detail.jpg";
    for (const file of [oddImage, alternativeImage]) {
      await fs.copyFile(path.join(fixture.root, site.logo), path.join(fixture.root, file));
    }
    await fixture.write("content/collections/fixture-collection.json", {
      id: "fixture-collection", publication: "published", name: "Fixture collection", description: "Example collection",
      legacyUrls: ["collection-previous-fixture.html"], images: [{ src: oddImage, alt: "Collection proof" }],
      lore: { markdown: "fixture-collection.md" },
    });
    await fixture.write("content/collections/fixture-collection.md",
      "![Collection Markdown](</assets/images/Weâld%20%26%20detail.jpg?edition=2#photo>)\n");
    await fixture.write("content/stories/fixture-story.md",
      "---\nid: fixture-story\npublication: published\ntitle: Fixture story\nlegacySlugs: [earlier-fixture-story]\n---\nA **synthetic** story.\n\n![Lore proof](<./assets/images/Éarring%20%231%20(proof).jpg?edition=2#photo>)\n");
    await fixture.write("content/products/fixture-archived.json", {
      id: "fixture-archived", name: "Archived fixture", publication: "archived", legacySlugs: ["fixture-old-url"],
    });
    await fixture.write("content/products/fixture-chain.json", {
      id: "fixture-chain", name: "Fixture Chain", publication: "published", orderable: true,
      type: "fixture-chains", description: "A synthetic item for browser tests.",
      lengthPricing: {
        method: "per-cm", presetLengths: [60, 75], defaultLengthCm: 60, minLengthCm: 55, maxLengthCm: 80,
        stepCm: 1, referenceLengthCm: 55, referenceRetail: 18.50, ratePerCm: 0.25,
        priceOverrides: { 60: 20, 61: 20.50, 75: 24, 80: 27.50 },
      },
      includedClaspId: "fixture-standard", alternativeClasps: { "fixture-upgrade": { priceDelta: 2, name: "Fixture upgrade" } },
      claspOptions: { "fixture-standard": { name: "Fixture standard" }, "fixture-upgrade": { name: "Fixture upgrade" } },
      images: [{ src: oddImage, alt: "Fixture image" }, { src: alternativeImage, alt: "Fixture hover image" }],
      storyIds: ["fixture-story"], collection: "fixture-collection",
      customisation: { pendant: { enabled: true, includedOptionId: "fixture-plain", allowedOptionIds: ["fixture-plain", "fixture-special"] } },
      pendantOptions: {
        "fixture-plain": { label: "Fixture plain" },
        "fixture-special": { label: "Fixture special", images: [{ src: alternativeImage, alt: "Fixture pendant image" }] },
      },
    });
    const result = fixture.run();
    assert.equal(result.status, 0, result.stderr);
    return { directory: path.join(fixture.root, "dist"), dispose: fixture.dispose };
  } catch (error) {
    await fixture.dispose();
    throw error;
  }
}
