# Gloamweald

Gloamweald is a storefront for handmade chainmail jewellery and accessories. Cloudflare Pages serves the site and runs the payment and order functions.

## Where to make changes

| Change | File or guide |
| --- | --- |
| Products, prices, photos, sizing, clasps, extenders and product lore | [Product editing guide](PRODUCT-EDITING-GUIDE.md) · [Catalogue](src/product-catalog.js) |
| The Weald’s stories and collection cards | [World content](src/world-content.js) |
| Shipping prices and the free-shipping threshold | [Shipping rates](src/shipping.js) |
| Payment setup, test orders and order emails | [Checkout and payments guide](CHECKOUT-GUIDE.md) |
| Site navigation and page content | The corresponding HTML file. Product and category URLs share [product.html](product.html) and [type.html](type.html). |

The browser and checkout import the same catalogue. Product IDs are the link between the shop, cart, order records and lore. Edit an existing product in its catalogue entry and keep its ID stable.

## Preview and publish

1. Make changes on a branch from `main`.
2. Run the checks from the repository root with Node.js 22 or later.

   ```sh
   node scripts/checkout-safety-check.mjs
   node --test scripts/checkout-preview-test.mjs
   ```

3. To preview locally, run `npx wrangler pages dev .` and open the URL it prints. To try test payments, use the setup in the [checkout and payments guide](CHECKOUT-GUIDE.md).
4. Push the branch and open its Cloudflare Pages deployment from the GitHub pull request. Check the affected pages on desktop and phone.
5. Merge into `main` after review. Wait for the Cloudflare Pages production check, then open the affected URLs on `gloamweald.com`.

If a release causes a problem, revert the merge with a new pull request. This restores the previous website code and tracked assets. Cloudflare secrets and provider settings are managed separately.
