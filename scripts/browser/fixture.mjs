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
    await fixture.edit("content/settings/world.json", (data) => ({ ...data, categories: [...new Set([...data.categories, "Fixture"])] }));
    await fixture.write("content/stories/fixture-story.md",
      "---\nid: fixture-story\npublication: published\ntitle: Fixture story\ncategory: Fixture\n---\nA **synthetic** story.\n");
    await fixture.write("content/products/fixture-archived.json", {
      id: "fixture-archived", name: "Archived fixture", publication: "archived", legacySlugs: ["fixture-old-url"],
    });
    await fixture.write("content/products/fixture-chain.json", {
      id: "fixture-chain", name: "Fixture Chain", publication: "published", orderable: true,
      type: "fixture-chains", description: "A synthetic item for browser tests.",
      lengthPrices: { 60: 20, 75: 24 }, defaultLengthCm: 60,
      includedClaspId: "fixture-standard", alternativeClasps: { "fixture-upgrade": { priceDelta: 2, name: "Fixture upgrade" } },
      claspOptions: { "fixture-standard": { name: "Fixture standard" }, "fixture-upgrade": { name: "Fixture upgrade" } },
      images: [{ src: site.logo, alt: "Fixture image" }], storyIds: ["fixture-story"],
    });
    const result = fixture.run("--original-images");
    assert.equal(result.status, 0, result.stderr);
    return { directory: path.join(fixture.root, "dist"), dispose: fixture.dispose };
  } catch (error) {
    await fixture.dispose();
    throw error;
  }
}
