# Everyday edits

## Add or update a product

Copy the [fixed-price example](content/examples/fixed-price-product.json) or [sized example](content/examples/sized-product.json) into `content/products/`. Name the file after its ID, and change the ID in the file. Keep that ID once customers have saved the piece or placed an order. The public URL defaults to `/products/<id>`. You can edit a name without changing its URL. If you need a new URL, set `slug` and add the former slug to `legacySlugs`.

- Use `price.amount` for a fixed price. Leave out `lengthPrices` when there is no size selector.
- For a sized piece, set its length buttons and retail prices in the same file.
- Use `images` in gallery order. Each entry needs a path under `assets/images/` and an alt description. On desktop the second photo is also the hover image. Add an original image at its full size. The build prepares shop and collection thumbnails automatically.
- Set `material`, `description`, `profile`, `specifications`, and other fields in that piece’s file. Set `productFamily` to the same value on different weights of the same design.
- Use a type from [catalogue.json](content/settings/catalogue.json). A new entry there creates a type page once published products use it. Products of that type can have any supported pricing or hardware configuration.
- Set `collection` to the collection’s ID and `storyIds` to a list of any relevant story IDs. The site builds the collection page membership and related story links from these fields.

### Finished lengths and prices

Sizes include the standard hardware. The **Other lengths** menu shows the sizes available to buy. For a custom length outside those options, the product page directs shoppers to contact Gloamweald.

Each product file holds its own range, preset buttons and default. Use these published records as examples.

- [Half-Persian Bracelet, Standard](content/products/half-persian-bracelet-standard.json)
- [Half-Persian Necklace, Standard](content/products/half-persian-necklace-standard.json)
- [Full Flat Persian Wallet Chain](content/products/full-flat-persian-wallet-chain.json)
- [Celtic Visions Standard](content/products/celtic-visions-bracelet-standard.json) and [Barbed Heavy](content/products/barbed-celtic-visions-bracelet.json), which use whole repeats

#### Manual lengths and prices

Edit the piece’s own JSON file in `content/products/`. The [sized example](content/examples/sized-product.json) shows all four sizing fields.

- `lengthPrices` is the full AUD price for every finished length you sell. Add a key such as `"18.5": 65.50` to sell 18.5 cm at $65.50 AUD. Change the amount to change the price everywhere. Remove the key to stop selling that length, and remove it from the preset list if it appears there.
- `presetLengths` lists the measurements shown as buttons, in display order. Every number in the list needs a price. As soon as you price a length outside that list, customers get the **Other lengths** dropdown with all priced lengths.
- `defaultLengthCm` is the button preselected on page load. Choose a length from `presetLengths`.
- Add an optional `sizingNote` for advice specific to the piece. Lengths include the attached standard hardware.

#### Generate lengths and prices from a rule

Add one `lengthPricing` object in the product file. Remove the top-level `lengthPrices`, `presetLengths`, `defaultLengthCm` and any fixed `price.amount` for that product. The build generates the same price list that the shop and checkout use. Keep a manual list when you need irregular size choices or price each size individually.

The examples below use sample prices. For workbook-priced products, copy `referenceRetail` and the applicable rate from **Code pricing**. Keep the supplied reference retail adjustment and use `roundTo: 1` for whole-dollar pricing.

**Per centimetre.** Set `minLengthCm`, `maxLengthCm` and `stepCm` to choose the sizes offered. Use `presetLengths` and `defaultLengthCm` for the buttons and the preselected size.

```json
{
  "lengthPricing": {
    "method": "per-cm",
    "presetLengths": [16, 18],
    "defaultLengthCm": 18,
    "minLengthCm": 14,
    "maxLengthCm": 25,
    "stepCm": 0.5,
    "referenceLengthCm": 18,
    "referenceRetail": 60,
    "ratePerCm": 2.50,
    "roundTo": 1
  }
}
```

**Per repeat.** Use this when a weave needs complete units. Measure the sample **with the included hardware** for `referenceLengthCm`. Count both end units in `referenceCount`, the preset and default counts, and the minimum and maximum counts. For `lengthPerRepeatCm`, divide the measured middle section by its number of units. Customers see finished lengths in centimetres. The repeat count is saved with the order.

```json
{
  "lengthPricing": {
    "method": "per-repeat",
    "presetCounts": [10, 13, 16],
    "defaultCount": 13,
    "minCount": 10,
    "maxCount": 16,
    "referenceCount": 12,
    "referenceLengthCm": 18.4,
    "lengthPerRepeatCm": 0.8,
    "referenceRetail": 64.93,
    "ratePerRepeat": 1.27,
    "roundTo": 1
  }
}
```

- Centimetre ranges include both endpoints, so the step must land exactly on the maximum. Repeat ranges include every whole count from the minimum to the maximum. Put only available sizes in the preset list and choose one of those as the default. Use up to 250 sizes and up to three decimal places for measurements. Customers see lengths rounded to one decimal place, and the build uses the precise values.
- `referenceRetail` is the full pre-round price in AUD at the reference size. The reference can sit outside the available range. The build adds or subtracts the AUD rate for the difference in centimetres or repeats, then rounds once to the nearest `roundTo` increment. Ties round up. The default is $0.01. Pre-round amounts and rates accept up to four decimal places.
- `priceOverrides` is optional. Its keys are centimetres for `per-cm` and whole counts for `per-repeat`. Each override sets the final length price before any clasp or pendant adjustments. Omit this field for workbook-priced products whose prices come from the generator.
- For repeat sizing, add an alternative clasp ID to the optional `sameLengthClaspIds` list only after confirming it uses the same finished measurements. Other alternative clasps are flagged in validation, on the product page and in the order so you can confirm the measurement separately.
- For a clasp you’ve only estimated, add `estimatedClaspOffsetsCm` to the repeat rule. For example, `{"toggle": -1.8}` means the toggle is about 1.8 cm shorter at the same repeat count. The price summary, cart and order show the approximate finished length. Pricing still uses the original repeat count and the clasp’s existing surcharge.

### Hardware

Use `includedClaspId` for the included clasp and `alternativeClasps` for upgrades. Use the shared clasp IDs in [catalogue.json](content/settings/catalogue.json), or add a product-specific option with a name and price adjustment. Use `claspNote` for a short note shown beneath the clasp choices. Clasp and pendant price adjustments are added to the length price.

A product inherits shared options only when its file names a `preset` from [product-presets.json](content/settings/product-presets.json). Review the affected products before changing a shared preset. Use `lengthPrices` or `lengthPricing` for sized products. A simple fixed-price piece needs no preset.

Measure finished lengths with the standard hardware. Use `pendantId` to offer one default pendant plus “No pendant.” For a larger set, use `customisation.pendant` to specify the included choice and allowed IDs, and `pendantOptions` to define choices unique to the piece.

## Publish, unpublish, archive, or restore

| `publication` | Result |
| --- | --- |
| `draft` or omitted | The product is out of the public build. |
| `published` | The product appears in the shop. Set `orderable: true` to sell it, or `false` for an enquiry-only page. |
| `archived` | The product is absent from listings and checkout. The original URL and aliases identify it as archived. Saved carts remove it and tell the shopper. Stories published separately stay available. |

Set the same record back to `published` to restore a product. Confirm its prices, options and photos before publishing. Keep archived records if old links still matter.

## Add a collection or story

Copy the [collection example](content/examples/collection.json) into `content/collections/`. The record supplies the page and card text, any photos, metadata, and collection lore. Its URL defaults to `collection-<id>.html`. Set products’ `collection` fields to the ID. Set the optional `theme` field to `morrigan`, `tenebris`, or `wyrm` to use one of the existing visual treatments. Leaving out `theme` uses the base collection styling. Keep the ID stable when changing the name. If you change `url`, list the old filename under `legacyUrls`. Collection lore can use the inline `paragraphs` list or a sibling Markdown file named by `lore.markdown`.

Copy the [story example](content/examples/story.md) into `content/stories/`. The text after the second `---` is the story. Blank lines separate paragraphs, and single and double asterisks mark emphasis and strong emphasis. Set `title`, `excerpt`, `category`, and `publication`. A published story is readable in The Weald and at `/stories/<id>` with or without a product. Keep that ID when changing the title. Add it to relevant products’ `storyIds`. Set a product’s optional `primaryStoryId` to control which story is featured, or leave it out to use the first published story in `storyIds`. Set a story’s author-owned `collectionId` to link to a collection. Use Markdown for emphasis, headings, lists and links.

Use `displayOrder` for products, collections and stories. Lower numbers appear first. Equal or missing numbers are sorted by filename, with unnumbered records after numbered records. Archived and draft stories and collections are omitted from the public site. Draft text committed to a public repository is still visible on GitHub.

## Shipping and preview

Edit the standard tracked rate and free shipping threshold in [shipping.json](content/settings/shipping.json). International delivery is quote-only. The cart and checkout use these settings for prices and delivery information.

Run `npm run validate` before publishing. It checks links, photos and the final price of each compatible configuration. An option discount can be negative as long as the complete item has a positive price. A missing published asset blocks the build. Missing images on drafts or retired records produce warnings.

Then open the affected page in `npm run dev` or the Cloudflare branch preview. Check product options and cart prices, or follow the links for a new collection or story. GitHub runs validation again on the pull request.

In Markdown, use a project image address such as `/assets/images/Photo%20name.jpg`. JSON image fields take the literal filename with its spaces.
