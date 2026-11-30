# Gloamweald product editing guide

Product data lives in [src/product-catalog.js](src/product-catalog.js). That file is the main place to edit products, product types, sizes, clasp options, price adjustments, orderable status, lore and images.

## Add a new product

1. Copy a similar entry in `LAUNCH_PRODUCT_DEFINITIONS`. Give the new piece its own `id` and keep it stable after publishing. The slug defaults to the ID, and the public URL is `/products/<slug>`. The display name can change independently.
2. Enter the name, description, material, status, and images. Leave unconfirmed finished measurements unset.
3. Select a `type` and `profile`, and enter the `aesthetics` that describe the finished piece. Use `components` for searchable additions such as gemstone, bone, or glass. Lore appears in the Components filter automatically when a product has a story.
4. Use the same `productFamily` on different weights of the same design and type. The product page generates **Explore other weights** automatically.
5. Add `lore` when the product has a story. Set compatible customisation options per piece and confirm them before accepting orders.
6. Keep `placeholderPrice: true` through test pricing. Once a piece has a confirmed price and can be fulfilled, update `price.amount`, set `placeholderPrice: false`, and set `orderable: true`.
7. Check the product page and option prices in a test cart before selling.

## Archive or reintroduce a product

Set `publication: "archived"` on the piece in `LAUNCH_PRODUCT_DEFINITIONS`
to hide it from the shop. Existing Weald stories can still reference its ID,
and its old product page points shoppers back to the active shop. To bring that
piece back, set `publication: "published"` and confirm its photographs,
options, length rules, and pricing.

The 36 pre-launch records are kept in `HISTORICAL_PRODUCTS`. When a new listing
matches an earlier piece, set `archivedSourceId` to the old ID to reuse its
verified configuration and link. Check the inherited options and images before
publishing the new listing.

## Change bracelet sizes

Many bracelet entries use the shared length options:

```js
options: STANDARD_BRACELET_LENGTHS,
```

That currently gives:

- 14-21 cm included
- 21.5-23 cm +$5
- 23.5-25 cm +$10

Keep the bracelet tolerance note on bracelet products so customers know the finished length may be slightly over the requested size, but never smaller.
Keep any piece-specific increments or limits. Review entries whose lengths are
marked provisional before enabling live orders.

## Change necklace lengths

The four single-weave necklaces use `SINGLE_WEAVE_NECKLACE_CUSTOMISATION`.
The four finished lengths are 41, 46, 51 and 56 cm, with 51 cm selected by
default. Each length includes the clasp and attachment hardware. Override
the length options on an individual product to set a surcharge through
`priceDelta`. The previous `necklaceAdjustmentOptions` helper remains
available for a product that needs adjustable lengths.

When real measurements are available, set `length.construction` with the
measured `wovenBaseCm`, `repeatCm`, `hardwareCm` and `toleranceCm`.
Use `hardwareCmByClasp` for hardware-length overrides keyed by clasp ID.
The catalogue calculates the nearest whole repeat count and rejects
combinations outside the specified tolerance. The launch values are nominal
until the weave and hardware measurements are confirmed.

Use the existing custom order enquiry for other finished lengths.

## Change clasp availability

Global clasp information is stored once in `CLASP_OPTIONS`.

Each product then lists which clasp IDs are compatible:

```js
includedOptionId: "lobster",
allowedOptionIds: ["lobster", "toggle", "medium-carabiner"],
```

The `includedOptionId` is the clasp supplied at no extra cost for that specific product. The included clasp must also appear in `allowedOptionIds`.

Do not add a clasp ID to a product unless that clasp is structurally suitable for that design.
Use `optionOverrides` under the product's clasp configuration when one piece
needs its own option price or images. The pendant configuration supports the
same overrides. Check both the default and pendant-free gallery before selling
a wallet chain.

## Change extender options

Bracelets continue to use the shared extender options:

```js
options: STANDARD_EXTENDER_OPTIONS,
```

That currently gives:

- 2-5 cm: $0
- 6-10 cm: +$1

Single-weave necklaces offer one optional 5 cm stainless steel extender for
AUD $1.00. Under a product's `customisation.extender`, set `enabled: false`
to remove it, or override the option's `priceDelta`, `images`, `material`,
and `dimensions` for that product. Use `compatibleClaspIds` to restrict the
extender to particular clasps.

## Change prices

There are several price layers:

- Base product price: `price.amount`
- Length surcharge: each length option's `priceDelta`
- Clasp surcharge: the global clasp option's `priceDelta`
- Extender surcharge: each extender option's `priceDelta`
- Pendant surcharge: each pendant option's `priceDelta`

The cart and checkout backend calculate the final item price from this catalogue data.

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
