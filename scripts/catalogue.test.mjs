import test from "node:test";
import assert from "node:assert/strict";
import data from "../src/catalogue-data.js";
import {
  GLOAMWEALD_PRODUCTS, GLOAMWEALD_ARCHIVED_PRODUCTS, canPurchaseProduct,
  configuredBaseAmount, configuredUnitAmount, normaliseProductConfiguration,
  lengthOptionsForProduct, productBySlug, isArchivedProductSlug, productDisplayPrice,
} from "../src/product-catalog.js";
import { checkoutShippingForOrder, normaliseOrder } from "../src/checkout-order.js";
import { CHECKOUT_SHIPPING_METHODS, checkoutShippingAmount, shippingInformationHtml, shippingOptionsForCountry } from "../src/shipping.js";
import { WORLD_LORE_FROM_EDGE, relatedProductsForStory } from "../src/world-content.js";

const orderInput = {
  shippingId: "au-standard",
  customer: {name: "Fixture", email: "fixture@example.test", address1: "1 Test Street", city: "Brisbane", state: "QLD", postcode: "4000", country: "AU"},
};
const fixed = {
  id: "fixture-earrings", name: "Fixture Earrings", publication: "published", orderable: true, placeholderPrice: false,
  type: "earrings", price: {amount: 25, currency: "AUD"},
};

test("fixed-price products need no length or clasp, and archives cannot be bought", () => {
  assert.equal(canPurchaseProduct(fixed), true);
  assert.equal(configuredUnitAmount(fixed, normaliseProductConfiguration(fixed)), 25);
  assert.equal(canPurchaseProduct({...fixed, publication: "draft"}), false);
  assert.equal(canPurchaseProduct({...fixed, publication: "archived"}), false);
});

test("individual length pricing and local hardware choices use server-owned amounts", () => {
  const sized = {
    ...fixed,
    claspOptions: {fastener:{name:"Fixture clasp",priceDelta:1.25}, included:{name:"Included clasp"}},
    customisation: {
      length: {enabled:true,required:true,defaultValue:21,options:[{value:17,label:"17 cm",retailPrice:29},{value:21,label:"21 cm",retailPrice:23}]},
      clasp: {enabled:true,includedOptionId:"included",allowedOptionIds:["included","fastener"]},
    },
  };
  const configured = normaliseProductConfiguration(sized, {length:{value:17, retailPrice:0},clasp:{id:"fastener", priceDelta:0}});
  assert.equal(configuredBaseAmount(sized, configured), 29);
  assert.equal(configuredUnitAmount(sized, configured), 30.25);
  assert.equal(productDisplayPrice(sized), "$23–$29 AUD");
  assert.throws(() => normaliseProductConfiguration(sized,{length:99}), /valid finished length/);
  assert.throws(() => normaliseProductConfiguration(sized,{length:17.00001}), /valid finished length/);
});

test("each live checkout uses catalogue amounts and each retired URL remains recognisable", () => {
  for (const product of GLOAMWEALD_PRODUCTS) {
    if (!canPurchaseProduct(product)) continue;
    assert.equal(productBySlug(product.slug).id, product.id);
    const lengths = lengthOptionsForProduct(product);
    for (const length of lengths.length ? lengths : [undefined]) {
      const [line] = normaliseOrder({
        ...orderInput, items: [{productId:product.id, price:0, selections:length ? {length:{value:length.value, retailPrice:0}} : {}}],
      }).items;
      assert.equal(line.unitAmount, configuredUnitAmount(product, line.selections));
      if (length?.retailPrice !== undefined) assert.equal(line.selections.length.retailPrice, length.retailPrice);
    }
  }
  for (const product of GLOAMWEALD_ARCHIVED_PRODUCTS) {
    assert.equal(isArchivedProductSlug(product.slug), true);
    for (const alias of product.legacySlugs || []) assert.equal(isArchivedProductSlug(alias), true);
    assert.throws(() => normaliseOrder({...orderInput,items:[{productId:product.id}]}), /unknown product/);
  }
});

test("shipping estimates, order validation and public copy use the same settings", () => {
  const standard = CHECKOUT_SHIPPING_METHODS["au-standard"];
  const threshold = data.shipping.freeStandardThreshold;
  assert.deepEqual(shippingOptionsForCountry("AU"), ["au-standard"]);
  assert.deepEqual(shippingOptionsForCountry("INTL"), ["international-quote"]);
  assert.equal(checkoutShippingAmount("au-standard", threshold - 0.01), standard.baseAmount);
  assert.equal(checkoutShippingAmount("au-standard", threshold), 0);
  assert.equal(checkoutShippingForOrder("au-standard", threshold).amount, 0);
  assert.throws(() => checkoutShippingForOrder("au-express", threshold), /Choose a valid shipping method/);
  assert.throws(() => checkoutShippingForOrder("international-quote", threshold, "INTL"), /needs a custom quote/);
  const copy = shippingInformationHtml(String);
  assert.ok(copy.includes(standard.baseAmount.toFixed(2)));
  assert.doesNotMatch(copy, /express/i);
  assert.equal(checkoutShippingAmount("international-quote", threshold), null);
  assert.equal(checkoutShippingAmount("missing", threshold), null);
});

test("reciprocal story links only list active products", () => {
  for (const story of WORLD_LORE_FROM_EDGE) {
    const expected = GLOAMWEALD_PRODUCTS.filter((p) => p.storyIds?.includes(story.id)).map((p) => p.id);
    assert.deepEqual(relatedProductsForStory(story.id).map((p) => p.id), expected);
  }
});
