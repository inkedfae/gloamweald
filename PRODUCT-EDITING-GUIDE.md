# Gloamweald product editing guide

Product data lives in [src/product-catalog.js](src/product-catalog.js). That file is the main place to edit products, product types, sizes, clasp options, price adjustments, orderable status, lore and images.

## Add a new product

1. Copy a similar entry in `LAUNCH_PRODUCT_DEFINITIONS`. Give the new piece its own `id` and keep it stable after publishing. The slug defaults to the ID, and the public URL is `/products/<slug>`. The display name can change independently.
2. Enter the name, description, material, status, and images. Leave unconfirmed finished measurements unset.
3. Select a `type` and `profile`, and enter the `aesthetics` that describe the finished piece. Use `components` for searchable additions such as gemstone, bone, or glass. Lore appears in the Components filter automatically when a product has a story.
4. Use the same `productFamily` on different weights of the same design and type. The product page generates **Explore other weights** automatically.
5. Add `lore` when the product has a story. Set compatible customisation options per piece and confirm them before accepting orders.
6. Enter the finished lengths and retail prices on the product. New launch-style entries are orderable by default. Set `orderable: false` if you want to show the piece without accepting orders.
7. Check the product page and option prices in a test cart before selling.

## Archive or reintroduce a product

Set `publication: "archived"` on the piece in `LAUNCH_PRODUCT_DEFINITIONS`
to hide it from the shop. Existing Weald stories can still reference its ID,
and its old product page points shoppers back to the active shop. To bring that
piece back, set `publication: "published"` and confirm its photographs,
options, length rules, and pricing.

To permanently remove a catalogue entry, first search for its ID in
`src/world-content.js` and in other products' `legacySlugs`. If a Weald card
uses its story or links to it, archive the product so those references keep
working. For an unreferenced entry, remove its object from
`LAUNCH_PRODUCT_DEFINITIONS`. If there is a current replacement, add the old
slug to that product's `legacySlugs` list. For a deleted product with no
replacement, the old address shows the standard Product not found page
with a Return to shop button.

`HISTORICAL_PRODUCTS` holds the four original stories referenced by The Weald.
Those records have no checkout configuration. For an old URL that points to
a new product, use `legacySlugs` on the new product.

## Set finished lengths and prices

Edit the product's entry in `LAUNCH_PRODUCT_DEFINITIONS` in `src/product-catalog.js`.

```js
lengthPrices: { 16: 54, 17: 55, 18: 56, 19: 58, 20: 59, 21: 61, 22: 62 },
defaultLengthCm: 19,
```

- To change a price, edit the AUD amount beside its length. For example,
  replace `22: 62` with `22: 64`.
- To add a length, add a centimetre and price pair. To remove a length,
  delete its pair. If you remove the default, select a remaining length.
- To change the default, edit `defaultLengthCm`. The value must match a key
  in `lengthPrices`.

Each number is the entire retail price at that length. The shop and product
page calculate their range from those prices, and checkout reads the selected
price from the same record. Extender, clasp and pendant modifiers are
applied to the selected price only. To maintain older incremental designs,
use `price.amount` and `customisation.length.options` with `priceDelta`
instead of `lengthPrices`. For a necklace with an advertised length, use
`necklaceAdjustmentOptions(51)` as the options list to offer 46–53 cm, with
51 cm as the advertised length.

Measure finished length including clasps and connecting hardware and excluding
extenders and dangling pendants. For a specific product, set
`customisation.length.construction` with measured `wovenBaseCm`, `repeatCm`,
`hardwareCm` and `toleranceCm`. Set `overlapCm` for any measured hardware
overlap, and use `hardwareCmByClasp` and `overlapCmByClasp` for overrides by
clasp ID. The catalogue calculates whole repeats and rejects combinations
outside the configured tolerance. Finished lengths are nominal until the
measurements are confirmed. Other lengths go through the custom order enquiry.

## Change clasp availability

Global clasp information is stored once in `CLASP_OPTIONS`.

For a launch product, add `alternativeClasps` to its catalogue entry:

```js
alternativeClasps: {
  "ring-clasp": { dimensions: "12 mm", priceDelta: 2.75 },
},
```

The carabiner is selected by default. Each listed alternative adds its own
`priceDelta` and disables extenders. A product with a single compatible clasp
assigns it automatically. Wallet chains include a carabiner at each end by
default. Add `"swivel-hook"` to a wallet chain's `alternativeClasps` to offer a
swivel hook at one end. The clasp box explains how the hook affects the
hardware and finished length.

For other custom clasp configurations, use `customisation.clasp` with
`enabled: true`, an `includedOptionId` included in `allowedOptionIds`, and
optional `optionOverrides` for product-specific pricing, images or extender
compatibility.

## Change extender options

Bracelet defaults are 3 cm at $0, 5 cm at $1, and 7 cm at $2. Necklace
options are 5 cm at $0 and 7 cm at $1. All extenders are permanently
attached during manufacture. The starting selection is always No extender.
Wallet chains currently have extenders disabled.

Override these defaults on the individual product under `customisation.extender`:

```js
extender: {
  enabled: true,
  options: [
    { value: 5, label: "5 cm", priceDelta: 1 },
  ],
},
```

Set `enabled: false` to remove extenders. Edit `value`, `label`, and
`priceDelta` to set length, display text and cost. Options can also include
`images`, `material`, `dimensions`, and `compatibleClaspIds`.

## Add lore to The Weald

Store the full story in the product's `lore` field in `src/product-catalog.js`.
Edit `WORLD_LORE_FROM_EDGE` in `src/world-content.js` to add a lore card.
Set `storyProductId` to the stable ID of the product containing the story
and add any associated IDs to `relatedProductIds`. Public product links
appear automatically for published matching IDs. Archived stories keep
their lore and associations.

## Add product images

1. Upload the photo files to `assets/images/catalogue/` in the repository. Use short,
   lowercase filenames with hyphens.
2. In `src/product-catalog.js`, find the product by its ID under
   `LAUNCH_PRODUCT_DEFINITIONS`. Add or replace its `images` list in the
   order you want the photos to appear. Set `src` to the exact file path
   and `alt` to a short description of that view.

```js
images: [
  {
    src: "assets/images/catalogue/your-product-front.webp",
    alt: "Stainless steel bracelet viewed from the front",
  },
  {
    src: "assets/images/catalogue/your-product-detail.webp",
    alt: "Close-up of the bracelet weave and clasp",
  },
],
```

The first file is the main photo. The second is also the preview that fades
in when you hover over the first photo on the desktop shop page. Use the
arrows to browse the photos in list order. The same list supplies the
individual product gallery and the mobile swipe gallery. With one photo,
the card shows it on its own. Set `images: []` to show “Photography coming
soon”. Put weight comparisons last in each relevant gallery. To show an
alternate clasp photo in its selector, set that clasp's `image` to the
photo's path. A shared comparison or clasp photo can use the same file in
multiple places.

To delete a photo, remove its reference from the product's `images` list,
clasp, pendant or extender options as applicable. Search the repository for
the filename before deleting the file. Leave any shared photo in place
while another product or page uses it.

The shop uses the same 4:5 frame and image fitting for each slide and the
hover preview. Photos can have different aspect ratios. A 4:5 portrait
photo fills the frame more closely, and the frame fills any spare space
around other photos. For updates and new products, the files and
`images` list are all you need to edit.

## Product type pages

Product-type page wording lives in `PRODUCT_TYPE_CONFIG`. To add a new type later:

1. Add one entry to `PRODUCT_TYPE_CONFIG`.
2. Assign that `type` to relevant products.
3. Add concise buying guidance if needed.

The reusable type page will use that data automatically.

## Verify your edits

Run both checks in the [README](README.md). Open the product and shop card
in the branch preview. Check image order, displayed price, selected defaults,
and each option you changed. If the product is orderable, add it to the cart
and confirm the size, hardware and price there. Use the [checkout guide](CHECKOUT-GUIDE.md)
for changes involving shipping, providers or payment tests.
