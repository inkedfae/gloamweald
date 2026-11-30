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

The 36 pre-launch records are kept in `HISTORICAL_PRODUCTS`. When a new listing matches an earlier piece, set `archivedSourceId` to the old ID to reuse relevant data and the legacy URL. Check the inherited options and images before publishing. The catalogue-visible demonstration is in `GLOAMWEALD_TEST_PRODUCTS` and uses the sandbox checkout.

## Set finished lengths and prices

Edit the product's entry in `LAUNCH_PRODUCT_DEFINITIONS` in `src/product-catalog.js`.

```js
lengthPrices: { 16: 1, 17: 1, 18: 1, 19: 1, 20: 1, 21: 1, 22: 6 },
defaultLengthCm: 19,
```

- To change a price, edit the AUD amount beside its length. For example,
  replace `22: 6` with `22: 45`.
- To add a length, add a centimetre and price pair. To remove a length,
  delete its pair. If you remove the default, select a remaining length.
- To change the default, edit `defaultLengthCm`. The value must match a key
  in `lengthPrices`.

Each number is the entire retail price at that length. The shop and product
page calculate their range from those prices, and checkout reads the selected
price from the same record. Extender, clasp and pendant modifiers are
applied to the selected price only. To maintain older incremental designs,
use `price.amount` and `customisation.length.options` with `priceDelta`
instead of `lengthPrices`. The original adjustment helpers remain available.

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

Each product then lists which clasp IDs are compatible:

```js
includedOptionId: "lobster",
allowedOptionIds: ["lobster", "toggle", "medium-carabiner"],
```

The `includedOptionId` is the clasp supplied at no extra cost for that specific product. The included clasp must also appear in `allowedOptionIds`.

Set these fields under the product’s `customisation.clasp` and include `enabled: true`. An entry with one compatible clasp assigns it automatically. Add a second compatible ID to show the clasp selection. Only add hardware suitable for the design.
Use `optionOverrides` under the product's clasp configuration when one piece
needs its own option price or images. The pendant configuration supports the
same overrides. Check both the default and pendant-free gallery before selling
a wallet chain.

## Change extender options

Bracelet defaults are 3 cm at $0, 5 cm at $1, and 7 cm at $2. Necklaces
default to an optional 5 cm extender at $1. All extenders are permanently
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

Product images are currently stored in:

```text
assets/images/
```

Use lowercase, URL-safe filenames where possible. Product image paths should be added to the product's `images` array:

```js
images: [
  {
    src: "assets/images/dark-elf-1.webp",
    alt: "Dark Elf Bracelet in stainless steel on a dark surface",
  },
],
```

The shop cards display images inside a 4:5 frame with `object-fit: contain`, so the full image stays visible. Future product photos ideally work well as 4:5 portrait images, but they do not need to be cropped exactly because the dark frame will fill any empty space.

## Product type pages

Product-type page wording lives in `PRODUCT_TYPE_CONFIG`. To add a new type later:

1. Add one entry to `PRODUCT_TYPE_CONFIG`.
2. Assign that `type` to relevant products.
3. Add concise buying guidance if needed.

The reusable type page will use that data automatically.
