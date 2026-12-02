# Gloamweald

Gloamweald is a Cloudflare Pages storefront for handmade chainmail, with stories and collections in The Weald.

| To change | Open |
| --- | --- |
| A product, price, photo, size, hardware option, or availability | [content/products](content/products) |
| A collection page, card, theme, or collection lore | [content/collections](content/collections) |
| An independent story or its excerpt | [content/stories](content/stories) |
| The Weald introduction, product categories, or shared hardware | [content/settings](content/settings) |
| Shipping rates, free shipping, or express upgrades | [shipping.json](content/settings/shipping.json) |
| Navigation, contact email, logo, or footer | [site.json](content/settings/site.json) |
| Orders, payment setup, or recovery | [Checkout guide](CHECKOUT-GUIDE.md) |

## Preview an edit

Install Node.js 24, then run these commands from the repository folder.

```sh
npm ci
npm test
npm run dev
```

Open the address Wrangler prints. The shop, content, and cart work locally without payment credentials. Use a configured Cloudflare Preview deployment to test payment.

The build discovers content files, checks their links and options, and generates the public site and responsive photos into `dist/`. The original photos stay in `assets/images/`. GitHub checks the content and runs the test suite and the build for each pull request. See the [product editing guide](PRODUCT-EDITING-GUIDE.md) for examples.

## Repository map

- `content/` contains editable records and examples.
- `templates/` contains the shared collection page, header, and footer. The other page layouts are the root HTML files.
- `src/storefront-*.js` handles storefront features. `src/product-catalog.js` implements the shared catalogue and authoritative prices.
- `functions/`, `migrations/`, and `workers/` contain checkout, the private order dashboard, database schema, and recovery job.
- `scripts/` contains the build and verification commands.

Cloudflare Pages should use `npm run build` and publish `dist` from the repository root. Follow the [checkout setup and cutover](CHECKOUT-GUIDE.md) before moving the production branch to this build.
