# Everyday edits

## Add or update a product

Copy the [fixed-price example](content/examples/fixed-price-product.json) or [sized example](content/examples/sized-product.json) into `content/products/`. Name the file after its ID, and change the ID in the file. Keep that ID once customers have saved the piece or placed an order. The public URL defaults to `/products/<id>`. You can edit a name without changing its URL. If you need a new URL, set `slug` and add the former slug to `legacySlugs`.

- Use `price.amount` for a fixed price. Leave out `lengthPrices` when there is no size selector.
- Use `lengthPrices` for a different full AUD price at each length. Set `defaultLengthCm` to an available length. Each clasp, extender, or pendant surcharge is added separately.
- Use `images` in gallery order. Each entry needs a path under `assets/images/` and an alt description. On desktop the second photo is also the hover image. Add an original image at its full size. The build prepares shop and collection thumbnails automatically.
- Set `material`, `description`, `profile`, `specifications`, and other fields in that piece’s file. Set `productFamily` to the same value on different weights of the same design.
- Use a type from [catalogue.json](content/settings/catalogue.json). A new entry there creates a type page once published products use it. Products of that type can have any supported pricing or hardware configuration.
- Set `collection` to the collection’s ID and `storyIds` to a list of any relevant story IDs. The site builds the collection page membership and related story links from these fields.

### Hardware and sizing

A product inherits shared options only when its file names a `preset` from [product-presets.json](content/settings/product-presets.json). Review the affected products before changing a shared preset. Choose either preset sizes, explicit `lengthPrices`, or advanced `customisation.length`. An explicit `customisation.extender` replaces the preset extender. Define special hardware in the product, then offer its ID in the corresponding selector. A simple fixed-price piece needs no preset. In each product file, use `includedClaspId` for the included clasp and `alternativeClasps` to list available upgrades. Use the shared clasp IDs in [catalogue.json](content/settings/catalogue.json), or add a product-specific option under `claspOptions` with a name and price adjustment. A clasp upgrade can explicitly allow extenders with `supportsExtender: true`. Use `claspNote` for a short note shown beneath that piece’s clasp choices.

Set `customisation.extender` to `{"enabled": false}` to turn extenders off, or provide an `options` list. Each option has a centimetre `value`, a `label`, and an optional `priceDelta`. Use `pendantId` to offer one default pendant plus “No pendant.” For a larger set, use `customisation.pendant` to specify the included choice and allowed IDs, and `pendantOptions` to define choices unique to the piece. Examples of extended settings are in existing wallet-chain and necklace records.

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

Change domestic rates, method labels, free-standard threshold and the express rate after that threshold in [shipping.json](content/settings/shipping.json). The cart and server calculate shipping with this data, and the build uses it to write delivery prices on the cart page.

Run `npm run validate` to check files and references. Then check the affected page in `npm run dev` or the Cloudflare branch preview. For a sale item, select its options and check the price in the cart. For a new collection or story, check its links from The Weald. GitHub runs validation again on the pull request.


Run `npm run validate` before publishing. The validator checks the final price of each compatible configuration, so an option discount can be negative as long as the complete item has a positive price. A missing file referenced by a published record blocks publication. Missing image files on drafts or retired records produce warnings, so the files can be restored when the product returns. In Markdown, use a project image address such as `/assets/images/Photo%20name.jpg`. JSON image fields take the literal filename with its spaces.
