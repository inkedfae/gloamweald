# Gloamweald

Gloamweald is a Cloudflare Pages storefront for handmade chainmail, with stories and collections in The Weald.

| To change | Open |
| --- | --- |
| A product, price, photo, size, hardware option, or availability | [content/products](content/products) |
| A collection page, card, theme, or collection lore | [content/collections](content/collections) |
| An independent story or its excerpt | [content/stories](content/stories) |
| Product categories, shared hardware, and option presets | [catalogue.json](content/settings/catalogue.json) and [product-presets.json](content/settings/product-presets.json) |
| The Weald introduction | [world-introduction.md](content/settings/world-introduction.md) |
| Delivery rates and the free standard shipping threshold | [shipping.json](content/settings/shipping.json) |
| Navigation, contact email, logo, or footer | [site.json](content/settings/site.json) |
| Orders, payment setup, or recovery | [Checkout guide](CHECKOUT-GUIDE.md) |

## Preview an edit

Install the Node.js version in `.nvmrc`, then run these commands from the repository folder.

```sh
npm ci
npm run validate
npm run dev
```

Open the address Wrangler prints. Save a file and refresh the page after the rebuild. An invalid edit leaves the last successful build running. The shop, content, and cart work locally without payment credentials. Use a configured Cloudflare Preview deployment to test payment.

The build discovers content files, checks their links and options, and generates the public site and responsive photos into `dist/`. The original photos stay in `assets/images/`. VS Code reads the JSON schemas automatically. GitHub runs content checks, tests, the build and a dependency audit for each pull request. See the [product editing guide](PRODUCT-EDITING-GUIDE.md) for examples.

## Repository map

- `content/` contains editable records and examples.
- `templates/` contains the shared collection and story pages, header, and footer. The other page layouts are the root HTML files.
- `src/storefront-*.js` handles storefront features. `scripts/build/length-pricing.mjs` generates size prices from product rules. `src/product-catalog.js` resolves the shared catalogue for the storefront and checkout.
- `functions/`, `migrations/`, and `workers/` contain checkout, the private order dashboard, database schema, and recovery job.
- `scripts/` contains the build and verification commands.
- `schemas/` describes the fields and validation rules for editable content.

Cloudflare Pages builds from the repository root with `npm run build` and publishes `dist`. Use a feature branch for preview and follow the checkout guide before a production release. [Cloudflare Pages preview and checkout guide](CHECKOUT-GUIDE.md#cloudflare-pages-preview)

## Developer checks

- `npm test` runs catalogue, maintenance and checkout simulations. `npm run test:routes` checks aliases, canonical links and error statuses in local Wrangler.
- `npm run build` generates the deployable site. `npx playwright install chromium` installs the browser for `npm run test:browser`.
- Capture comparable screenshots with `npm run visual -- capture dist visual-results/after`. Save the before build and capture it into `visual-results/before`, using the same Chromium version and environment. Run `npm run visual -- compare visual-results/before visual-results/after`. Review differences and missing pages before accepting them.

See [verification and remaining deployment checks](VERIFICATION.md).
