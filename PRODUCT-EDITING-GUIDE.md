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

Standard sized pieces inherit their type’s usual options. In each product file, use `includedClaspId` for the included clasp and `alternativeClasps` to list available upgrades. Use the shared clasp IDs in [catalogue.json](content/settings/catalogue.json), or add a product-specific option under `claspOptions` with a name and price adjustment. A clasp upgrade can explicitly allow extenders with `supportsExtender: true`. Use `claspNote` for a short note shown beneath that piece’s clasp choices.

Set `customisation.extender` to `{"enabled": false}` to turn extenders off, or provide an `options` list. Each option has a centimetre `value`, a `label`, and an optional `priceDelta`. Use `pendantId` to offer one default pendant plus “No pendant.” For a larger set, use `customisation.pendant` to specify the included choice and allowed IDs, and `pendantOptions` to define choices unique to the piece. Examples of extended settings are in existing wallet-chain and necklace records.

## Publish, unpublish, archive, or restore

| `publication` | Result |
| --- | --- |
| `draft` or omitted | The product is out of the public build. |
| `published` | The product appears in the shop. Set `orderable: true` to sell it, or `false` for an enquiry-only page. |
| `archived` | The product is absent from listings and checkout. The original URL and aliases identify it as archived. Saved carts remove it and tell the shopper. Stories published separately stay available. |

Set the same record back to `published` to restore a product. Confirm its prices, options and photos before publishing. Keep archived records if old links still matter.

## Add a collection or story

Copy the [collection example](content/examples/collection.json) into `content/collections/`. The record supplies the page and card text, any photos, metadata, and collection lore. Its URL defaults to `collection-<id>.html`. Set products’ `collection` fields to the ID. Set the optional `theme` field to `morrigan`, `tenebris`, or `wyrm` to use one of the existing visual treatments. An empty theme uses the base collection styling.

Copy the [story example](content/examples/story.md) into `content/stories/`. The text after the second `---` is the story. Blank lines separate paragraphs, and single and double asterisks mark emphasis and strong emphasis. Set `title`, `excerpt`, `category`, and `publication`. A published story is readable in The Weald with or without a product. Add its ID to any associated product. You can also link from the story to a collection via `collectionId`.

Use `order` on collection and story records and `displayOrder` on product records to control their default display order. Entries with no order follow ordered entries.

## Shipping and preview

Change rates, methods, the Australian free-standard threshold, and the express upgrade in [shipping.json](content/settings/shipping.json). The cart and server calculate shipping with this data, and the build uses it to write delivery prices on the cart page.

Run `npm test` and `npm run build`. Then check the affected page in `npm run dev` or the Cloudflare branch preview. For a sale item, select its options and check the price in the cart. For a new collection or story, check its links from The Weald. GitHub runs validation again on the pull request.
