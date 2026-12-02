import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test, { before, after } from "node:test";
import { browserContext, openPreview } from "./preview.mjs";
import { createBrowserFixture } from "./fixture.mjs";

const require = createRequire(import.meta.url);
const product = "/products/fixture-chain";
let fixture;
before(async () => { fixture = await createBrowserFixture(); });
after(async () => { await fixture?.dispose(); });

async function setup(t, options = {}, endpoints = {}) {
  const preview = await openPreview(fixture.directory, endpoints);
  t.after(() => preview.close());
  const context = await browserContext(preview, { reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  return { context, page, visit: (url) => page.goto(preview.origin + url) };
}

test("shop filters, keyboard gallery, product options, and cart edit work at normal entry points", async (t) => {
  const { page, visit } = await setup(t, { viewport: { width: 390, height: 844 }, hasTouch: true });
  await visit("/shop.html");
  const gallery = page.locator(".product-photo").first();
  await gallery.focus();
  await gallery.press("Enter");
  await page.locator("#image-lightbox[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#image-lightbox").waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement?.matches(".product-photo"));
  await page.locator('[data-filter-value="fixture-chains"]').click();
  await page.locator("#shop-search").fill("Fixture Chain");
  assert.equal(await page.locator("[data-product]:visible").count(), 1);
  await page.locator("[data-product]:visible a[data-product-link]").first().click();
  await page.locator('label:has([name="length"][value="75"])').click();
  await page.locator('label:has([name="clasp"][value="fixture-upgrade"])').click();
  await page.locator("[data-product-add-button]").click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.locator(".cart-line").waitFor();
  await page.getByRole("button", { name: /Add one Fixture Chain/ }).click();
  assert.equal(await page.locator(".cart-line .quantity-control span").innerText(), "2");
  await page.getByRole("link", { name: "Adjust" }).click();
  await page.getByRole("button", { name: "Update cart" }).waitFor();
  assert.equal(await page.locator('[name="clasp"]:checked').getAttribute("value"), "fixture-upgrade");
  assert.equal(await page.locator('[name="length"]:checked').getAttribute("value"), "75");
});

test("saved price changes, removed options, and interrupted checkout are apparent", async (t) => {
  const { page, visit } = await setup(t, {}, {
    "/api/checkout-status": { state: "pending", provider: "stripe", canCancel: true, resumeUrl: "https://checkout.stripe.com/c/fixture" },
    "/api/cancel-checkout": { cancelled: true },
  });
  await visit("/cart.html");
  await page.evaluate(() => {
    localStorage.setItem("gloamweald-checkout-key", "00000000-0000-4000-8000-000000000000");
    localStorage.setItem("gloamweald-cart", JSON.stringify([
      { id: "fixture-chain", quantity: 1, price: 0.01, selections: { length: 75, clasp: "fixture-upgrade" } },
      { id: "fixture-chain", quantity: 1, selections: { length: 999, clasp: "removed" } },
    ]));
  });
  await page.reload();
  await page.locator("[data-cart-price-changes]").waitFor();
  assert.match(await page.locator("[data-cart-price-changes]").innerText(), /changed from \$0\.01/);
  assert.match(await page.locator("[data-cart-unavailable]").innerText(), /no longer available/);
  assert.equal(await page.locator(".cart-line").count(), 1);
  const resume = page.getByRole("link", { name: "Resume card payment" });
  await resume.waitFor();
  assert.equal(await resume.getAttribute("href"), "https://checkout.stripe.com/c/fixture");
  await page.locator("[data-cancel-checkout]").click();
  await page.locator("[data-active-checkout]").waitFor({ state: "hidden" });
  await page.locator("[data-dismiss-cart-prices]").click();
  await page.reload();
  assert.equal(await page.locator("[data-cart-price-changes]").isVisible(), false);
  assert.equal(await page.locator(".cart-line").count(), 1);
});

test("payment confirmation removes matching purchased quantities only", async (t) => {
  const { page, visit } = await setup(t);
  await visit("/cart.html");
  await page.evaluate(async () => {
    const cart = await import("/src/storefront-cart.js");
    const { configuredCartLine } = await import("/src/product-catalog.js");
    const line = configuredCartLine({ productId: "fixture-chain", selections: { length: 75, clasp: "fixture-upgrade" } });
    cart.addConfiguredToCart(line);
    cart.rememberPurchasedCart("cs_test_fixture", [line]);
    cart.addConfiguredToCart(line);
  });
  const success = "/success.html?provider=stripe&session_id=cs_test_fixture";
  await visit(success);
  await page.getByText(/Review any remaining items in your cart/).waitFor();
  await visit(success);
  await page.getByText(/Review any remaining items in your cart/).waitFor();
  await visit("/cart.html");
  assert.equal(await page.locator(".cart-line .quantity-control span").innerText(), "1");
});

test("stories, keyboard modal focus, archives, and initial product information work", async (t) => {
  const { context, page, visit } = await setup(t);
  await visit("/weald.html");
  await page.locator(".weald-cover__reveal button").click();
  const story = page.getByRole("button", { name: "Read lore for Fixture story" });
  await story.focus();
  await story.press("Enter");
  await page.locator("#product-lore-dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#product-lore-dialog").waitFor({ state: "hidden" });
  assert.equal(await story.evaluate((element) => document.activeElement === element), true);
  assert.equal((await visit("/products/fixture-old-url")).status(), 200);
  await page.getByRole("heading", { name: "This design is archived" }).waitFor();
  assert.equal((await visit("/products/unknown-fixture")).status(), 404);
  const noScripts = await browserContext({ browser: context.browser(), origin: new URL(page.url()).origin }, { javaScriptEnabled: false });
  t.after(() => noScripts.close());
  const fallback = await noScripts.newPage();
  const origin = new URL(page.url()).origin;
  await fallback.goto(origin + product);
  await fallback.getByRole("heading", { name: "Fixture Chain" }).waitFor();
  assert.match(await fallback.locator('link[rel="canonical"]').getAttribute("href"), /\/products\/fixture-chain$/);
  await fallback.goto(origin + "/stories/fixture-story");
  await fallback.getByRole("heading", { name: "Fixture story" }).waitFor();
});

test("local and session storage failures keep the current page usable", async (t) => {
  const { context, page, visit } = await setup(t);
  await context.addInitScript(() => {
    for (const access of ["getItem", "setItem", "removeItem"]) Storage.prototype[access] = () => { throw new Error("Storage denied"); };
  });
  await visit(product);
  await page.locator("label:has([name=length][value='75'])").click();
  await page.locator("[data-product-add-button]").click();
  await page.getByRole("link", { name: "View cart" }).waitFor();
  assert.equal(await page.locator("[data-cart-count]").textContent(), "1");
});

test("core pages and the revealed Weald pass automated WCAG 2.0 and 2.1 A and AA checks", async (t) => {
  const { page, visit } = await setup(t);
  for (const url of ["/shop.html", product, "/cart.html", "/stories/fixture-story", "/weald.html"]) {
    await visit(url);
    if (url === "/weald.html") await page.locator(".weald-cover__reveal button").click();
    await page.addScriptTag({ path: require.resolve("axe-core") });
    const violations = await page.evaluate(async () => (await window.axe.run({
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    })).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target }) => target) })));
    assert.deepEqual(violations, [], url);
  }
});
