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
  await page.locator(".cart-line .quantity-control span").filter({ hasText: /^2$/ }).waitFor();
  await page.getByRole("link", { name: "Adjust" }).click();
  await page.getByRole("button", { name: "Update cart" }).waitFor();
  assert.equal(await page.locator('[name="clasp"]:checked').getAttribute("value"), "fixture-upgrade");
  assert.equal(await page.locator('[name="length"]:checked').getAttribute("value"), "75");
});

test("Other lengths share prices with presets and are restored when editing the cart", async (t) => {
  const { page, visit } = await setup(t, { viewport: { width: 390, height: 844 }, hasTouch: true });
  await visit(product);
  const otherLengths = page.getByRole("radio", { name: "Other lengths" });
  const dropdown = page.getByRole("combobox", { name: "Other lengths" });
  const amount = page.locator("[data-price-summary] .summary-total dd");
  await page.getByRole("radio", { name: /60 cm/ }).waitFor();
  assert.equal(await dropdown.isVisible(), false);
  assert.equal(await amount.innerText(), "$20.00");
  const customRequest = page.locator("p").filter({ hasText: "Need a custom length outside the listed options?" });
  assert.equal(await customRequest.getByRole("link", { name: "Contact Gloamweald" }).getAttribute("href"), "contact.html");

  await page.locator('.size-option:has([name="length"][value="75"])').click();
  await otherLengths.press("Space");
  assert.equal(await dropdown.isVisible(), true);
  assert.equal(await dropdown.inputValue(), "75");
  assert.equal(await amount.innerText(), "$24.00");

  for (const [length, price] of [["55", "$18.50"], ["80", "$27.50"], ["61", "$20.50"]]) {
    await dropdown.selectOption(length);
    assert.equal(await amount.innerText(), price);
  }
  await page.locator('.size-option:has([name="length"][value="60"])').click();
  assert.equal(await dropdown.isVisible(), false);
  assert.equal(await amount.innerText(), "$20.00");
  await otherLengths.press("Space");
  await dropdown.selectOption("61");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("link", { name: "View cart" }).click();
  assert.match(await page.locator(".cart-line").innerText(), /61 cm/);
  assert.equal(await page.locator("[data-cart-subtotal]").innerText(), "$20.50");
  await page.getByRole("link", { name: "Adjust" }).click();
  await page.getByRole("button", { name: "Update cart" }).waitFor();
  assert.equal(await otherLengths.isChecked(), true);
  assert.equal(await dropdown.inputValue(), "61");
  assert.equal(await amount.innerText(), "$20.50");
});

test("a discount applies to items, survives refresh and can be removed without changing shipping", async (t) => {
  const { page, visit } = await setup(t, { viewport: { width: 390, height: 844 } });
  await page.route("**/api/discount-code", async (route) => {
    if (route.request().postDataJSON().code === "fixture15") {
      await route.fulfill({ json: { code: "FIXTURE15", percent: 15 } });
    } else {
      await route.fulfill({ status: 400, json: { error: "That discount code is invalid or has expired." } });
    }
  });
  await visit("/cart.html");
  await page.evaluate(() => localStorage.setItem("gloamweald-cart", JSON.stringify([
    { id: "fixture-chain", quantity: 8, selections: { length: 60 } },
  ])));
  await page.reload();
  await page.locator(".cart-line").waitFor();
  assert.equal(await page.locator("[data-discount-panel] + [data-paypal-checkout]").count(), 1);
  const input = page.getByRole("textbox", { name: "Discount code" });
  assert.equal(await input.isVisible(), false);
  await page.getByText("Have a discount code?", { exact: true }).click();
  await input.fill("invalid");
  await input.press("Enter");
  await page.getByText("That discount code is invalid or has expired.", { exact: true }).waitFor();
  assert.equal(await page.locator("[data-cart-discount]").isVisible(), false);
  await input.fill("fixture15");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await page.locator("[data-cart-discount]").waitFor();
  assert.equal(await page.locator("[data-cart-subtotal]").innerText(), "$160.00");
  assert.equal(await page.locator("[data-cart-discount] dd").innerText(), "-$24.00");
  assert.equal(await page.locator("[data-cart-shipping]").innerText(), "$0.00");
  assert.equal(await page.locator("[data-cart-total]").innerText(), "$136.00");
  await page.reload();
  await page.locator("[data-cart-discount]").waitFor();
  await page.route("**/api/create-stripe-session", (route) =>
    route.fulfill({ status: 409, json: { error: "Fixture checkout stopped." } }));
  for (const [name, value] of Object.entries({
    name: "Test Buyer", email: "buyer@example.test", address1: "1 Test Street",
    city: "Brisbane", state: "QLD", postcode: "4000",
  })) {
    await page.locator(`[data-checkout-form] [name="${name}"]`).fill(value);
  }
  await page.getByRole("button", { name: "Prepare enquiry email" }).click();
  await page.getByRole("heading", { name: "Enquiry email ready" }).waitFor();
  const checkoutRequest = page.waitForRequest((request) => request.url().endsWith("/api/create-stripe-session"));
  await page.getByRole("button", { name: "Continue to Stripe" }).click();
  assert.deepEqual((await checkoutRequest).postDataJSON().discount, { code: "FIXTURE15", percent: 15 });
  await page.locator("[data-stripe-status]").getByText("Fixture checkout stopped.", { exact: true }).waitFor();
  await page.getByText("Have a discount code?", { exact: true }).click();
  await page.locator("[data-remove-discount]").click();
  await page.locator("[data-cart-discount]").waitFor({ state: "hidden" });
  assert.equal(await page.locator("[data-cart-total]").innerText(), "$160.00");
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
    await cart.addConfiguredToCart(line);
    await cart.rememberPurchasedCart("cs_test_fixture", cart.cartLineItems());
    await cart.addConfiguredToCart(line);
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
  await page.getByRole("status").filter({ hasText: "Items cannot be kept" }).waitFor();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.locator("[data-cart-storage]").waitFor();
  await page.locator("[data-cart-empty]").waitFor();
});

test("core pages and the revealed Weald pass automated WCAG 2.0 through 2.2 A and AA checks", async (t) => {
  const { page, visit } = await setup(t);
  for (const url of ["/shop.html", product, "/cart.html", "/stories/fixture-story", "/weald.html"]) {
    await visit(url);
    if (url === "/weald.html") await page.locator(".weald-cover__reveal button").click();
    await page.addScriptTag({ path: require.resolve("axe-core") });
    const violations = await page.evaluate(async () => (await window.axe.run({
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    })).violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target }) => target) })));
    assert.deepEqual(violations, [], url);
  }
});

test("delayed and simultaneous confirmations consume only their own saved units and checkout reference", async (t) => {
  const { page, context, visit } = await setup(t);
  await visit("/cart.html");
  const other = await context.newPage();
  await other.goto(page.url());
  await page.evaluate(async () => {
    const cart = await import("/src/storefront-cart.js");
    const { configuredCartLine } = await import("/src/product-catalog.js");
    await cart.addConfiguredToCart(configuredCartLine({ productId: "fixture-chain", selections: { length: 75 } }));
    await cart.rememberPurchasedCart("cs_test_fixture", cart.cartLineItems(), "earlier-checkout");
  });
  await other.evaluate(async () => {
    const cart = await import("/src/storefront-cart.js");
    const { configuredCartLine } = await import("/src/product-catalog.js");
    await cart.addConfiguredToCart(configuredCartLine({ productId: "fixture-chain", selections: { length: 75 } }));
    await cart.rememberPurchasedCart("cs_test_other", cart.cartLineItems(), "newer-checkout");
    localStorage.setItem("gloamweald-checkout-key", "newer-checkout");
  });
  const success = new URL("/success.html?provider=stripe&session_id=cs_test_fixture", page.url()).href;
  await Promise.all([page.goto(success), other.goto(success)]);
  await Promise.all([page, other].map((tab) => tab.getByText(/Review any remaining items/).waitFor()));
  await visit("/cart.html");
  assert.equal(await page.locator(".quantity-control span").innerText(), "1");
  assert.equal(await page.evaluate(() => localStorage.getItem("gloamweald-checkout-key")), "newer-checkout");
});

test("unusual image filenames decode in cards, galleries, product options, collections and story Markdown", async (t) => {
  const { page, visit } = await setup(t);
  const images = [];
  page.on("response", (response) => {
    if (response.url().includes("/assets/images/")) images.push(response);
  });
  async function decoded(locator, url) {
    await locator.first().waitFor({ state: "attached" });
    const source = await locator.first().evaluate(async (image) => {
      image.loading = "eager";
      await image.decode();
      if (!image.naturalWidth) throw new Error("Image failed to decode.");
      return image.currentSrc;
    });
    assert.match(decodeURIComponent(new URL(source).pathname), url);
  }
  await visit("/shop.html");
  const photo = page.locator(".product-photo").first();
  await decoded(photo.locator("img").first(), /Éarring #1 \(proof\)\.jpg\.card-\d+\.webp$/);
  await photo.hover();
  const hover = photo.locator(".shop-photo-hover img");
  if (await hover.count()) await decoded(hover, /Weâld & detail\.jpg\.card-\d+\.webp$/);
  await photo.click();
  await decoded(page.locator("#image-lightbox img").first(), /Éarring #1 \(proof\)\.jpg$/);
  await visit(product);
  await decoded(page.getByAltText("Fixture image"), /Éarring #1 \(proof\)\.jpg$/);
  await page.locator('label:has([name="pendant"][value="fixture-special"])').click();
  await decoded(page.getByAltText("Fixture pendant image"), /Weâld & detail\.jpg$/);
  await visit("/collection-previous-fixture.html");
  await decoded(page.getByAltText("Collection proof"), /Éarring #1 \(proof\)\.jpg$/);
  await decoded(page.getByAltText("Collection Markdown"), /Weâld & detail\.jpg$/);
  await visit("/stories/earlier-fixture-story");
  assert.match(await page.locator('link[rel="canonical"]').getAttribute("href"), /\/stories\/fixture-story$/);
  await decoded(page.getByAltText("Lore proof"), /Éarring #1 \(proof\)\.jpg$/);
  await visit("/weald.html");
  await page.locator(".weald-cover__reveal button").click();
  await page.getByRole("button", { name: "Read lore for Fixture story" }).click();
  await decoded(page.locator("#product-lore-dialog").getByAltText("Lore proof"), /Éarring #1 \(proof\)\.jpg$/);
  assert.ok(images.some((response) => response.ok() && response.url().includes("%23")));
});

test("session storage survives navigation and confirmations preserve the cart when Web Locks are unavailable", async (t) => {
  const { context, page, visit } = await setup(t);
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "locks", { configurable: true, get: () => undefined });
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage) throw new Error("Local storage denied");
      return set.call(this, key, value);
    };
  });
  await visit(product);
  await page.locator("label:has([name=length][value='75'])").click();
  await page.locator("[data-product-add-button]").click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.locator(".cart-line").waitFor();
  await page.evaluate(async () => {
    const cart = await import("/src/storefront-cart.js");
    await cart.rememberPurchasedCart("cs_test_fixture", cart.cartLineItems());
  });
  await visit("/success.html?provider=stripe&session_id=cs_test_fixture");
  await page.getByText(/Review any remaining items/).waitFor();
  await visit("/cart.html");
  assert.equal(await page.locator(".quantity-control span").innerText(), "1");
});

test("cart edits use the current quantity and do not recreate an item another tab removed", async (t) => {
  const { page, context, visit } = await setup(t);
  await visit(product);
  await page.locator("[data-product-add-button]").click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.locator(".cart-line").waitFor();
  const other = await context.newPage();
  await other.goto(page.url());
  await page.getByRole("link", { name: "Adjust" }).click();
  await page.getByRole("button", { name: "Update cart" }).waitFor();
  await other.getByRole("button", { name: /Add one Fixture Chain/ }).click();
  await other.locator(".quantity-control span").filter({ hasText: /^2$/ }).waitFor();
  await page.getByRole("button", { name: "Update cart" }).click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.locator(".quantity-control span").filter({ hasText: /^2$/ }).waitFor();
  await page.getByRole("link", { name: "Adjust" }).click();
  await page.getByRole("button", { name: "Update cart" }).waitFor();
  await other.getByRole("button", { name: "Remove", exact: true }).click();
  await other.locator("[data-cart-empty]").waitFor();
  await page.getByRole("button", { name: "Update cart" }).click();
  await page.getByText(/This item is no longer in your cart/).waitFor();
});
