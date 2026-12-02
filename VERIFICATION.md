# Gloamweald refactor verification

This pass starts from the draft branch at `873bd426140e1579ede698075378ef4975bb80a0`. The comparison with `main` uses `171b22e93494f5621dc9a0194053beb097f8dfc8`.

The draft branch already improved on `main` by separating the catalogue into editable files, generating collection pages, resizing catalogue imagery, and recording orders before payment. This pass makes inherited product options explicit and validates edits before publication. It also addresses stale carts, strengthens the recovery path, and separates the storefront code by feature. Checkout and fulfilment have more infrastructure than on `main` because they now retain an independent record of a purchase and retry failures. Routine content edits stay within `content/`.

## Findings and implementation

| Brief area | Result |
| --- | --- |
| Repository organisation and authoring | Fixed. Products, collections, stories, shared settings and examples are separated by purpose. There is a single generated catalogue for the browser and Pages Functions. JSON schemas and VS Code associations explain valid fields while editing. |
| Content validation and build | Fixed. Unknown keys, invalid types, invalid amounts, missing references, image paths, URL collisions and unsupported themes fail with the file and field. A link to a known draft or archived entry produces a warning and is omitted publicly. The build stages both the site and the catalogue before replacing the previous output. |
| Product setup and commercial state | Fixed. Products name their optional presets. One record controls each product's prices, descriptions, media and options. Publication and orderability are separate. Fixed-price pieces need neither sizing nor hardware. Explicit length prices and product-specific options remain supported. |
| Stories and collections | Fixed. Collection membership derives from products. Published stories work independently and have stable URLs. Product references generate reciprocal links, with an optional primary-story ID. Story Markdown is rendered safely. Collection lore can stay in the collection file or use sibling Markdown. Display order uses one field and a deterministic filename tie-break. |
| Collection membership | Different implementation accepted. Each product still has one collection. There was no existing multi-collection requirement, and this keeps routine category edits direct. |
| Archive, restoration and saved carts | Fixed. Drafts stay outside the deployment. Archived products publish a minimal record for old URLs and saved carts. Removed or incompatible selections are discarded with an explanation. Changed prices are shown before checkout. Payment confirmation subtracts matching purchased quantities and retains other cart items. An older cart without an item price has no historical value to compare. |
| Assets and local preview | Fixed. The build checks asset references and reuses cached responsive images, retaining originals for galleries. A valid edit rebuilt through the watcher. An invalid edit left the prior preview serving, and a correction rebuilt automatically. |
| Frontend organisation and CSS | Mitigated. Card rendering, galleries, filters, product page, type page, lore and cart have separate entry points or modules. A shop's initial filters and the shared cart link are now present in HTML. CSS gained labelled sections and kept the existing cascade. Feature-specific stylesheet files remain. |
| Shared site settings and shipping | Fixed for routine edits. Public brand, navigation and contact settings are separate from operational secrets and email configuration. Shipping calculation, validation and displayed rates use one data source. Domestic tracked delivery and quote-only international shipping remain the supported flows. |
| Order reliability | Fixed in local simulation. Stripe and PayPal persist complete order details before provider calls. Provider verification and order state transactions prevent duplicate paid orders and notification jobs. A refund delivered early is held when the matching payment arrives. Pending attempts can be resumed or cancelled where supported. Notification and provider reconciliation jobs run independently. |
| Private dashboard and financial review | Fixed in local simulation. The dashboard verifies Cloudflare Access identity and origin before mutations. It shows fulfilment and separate delivery statuses, allows resending eligible failures, and rechecks existing provider references without starting another capture. Partial refunds, reversals and disputes can require review. Archived purchases retain saved order details. |
| Legacy checkout compatibility | Mitigated. Signed legacy PayPal checkouts remain supported. Stripe recovery can rebuild stored orders from verified sessions and paid line descriptions. It resumes after an interrupted write and observes previous email markers. Historic construction data never recorded by a provider still requires manual review. |
| Operational diagnostics and monitoring | Mitigated. The scheduled job reports failures and persistent unresolved work to an independent heartbeat. Missing live provider credentials are flagged without blocking retries for recorded sales. Pages and Worker bundling and both local D1 migrations passed. Hosted credentials, quotas, auth, cron and alert delivery remain external checks. |
| Data retention and rollback | Mitigated. The second migration is additive. Automatic cleanup targets expired unpaid attempts and old email-event records. Paid orders remain. The checkout guide describes staged rollout, private backup and recovery. A policy for historic paid records depends on the merchant's obligations. |
| Dependencies and public files | Fixed at the audited lockfile. The three high-severity entries were one transitive advisory in Wrangler's local WebSocket tooling. A same-major `ws` override resolved the audit. An allowlist and mutation test exclude private HTML, unused modules, environment files, draft records and archived assets. |
| Input and webhook security | Mitigated. Checkout and administrative bodies are bounded, and order validation precedes payment initiation. Signed webhook and Access tests cover rejected and duplicate events. A broader provider-aware public CSP and traffic rules need a hosted sandbox run. The private dashboard keeps its restrictive CSP. |
| SEO and routes | Fixed for the supported URLs. Generated product pages supply metadata, canonical URLs, genuine unknown-product 404s and basic information without JavaScript. Published stories have standalone pages and the sitemap excludes checkout and private views. Aliases retain their URLs and point canonically at the live record. Structured product data omits offer ranges and stock claims. |
| Rendering choices | Mitigated. The shop pre-renders filters and accessible fallback links, and product and type pages supply concise no-JavaScript content. The interactive gallery and purchase form use one browser renderer. Full server-side duplication of the interactive pages was deferred. |
| Accessibility | Fixed for the issues identified in the measured flows. Automated WCAG A and AA checks and keyboard tests cover core pages, the revealed Weald, gallery and lore dialogs. Accessibility of hosted payment components and a manual screen-reader walkthrough remain unverified. |
| CI and maintainer workflow | Fixed locally. The branch adds disposable content fixtures, browser tests, a dependency audit and reusable visual tooling. Routine editing uses the JSON or Markdown records and passes without changing templates or tests. A first-time maintainer's usability has been exercised through synthetic edits, with no independent human trial. |

## Preservation checks

- Compared all 21 published product records, including descriptions, specifications, relationships, images, display order and URLs. The same four historic pieces remain archived. All 1,161 valid length, clasp, extender and pendant combinations matched, including prices.
- Local Wrangler served established collection and product aliases, retained archived links, and returned HTTP 404 for an unknown product. The new standalone story route served the published Markdown with JavaScript disabled.
- Captured 63 existing pages and states in Chromium at each of 1440 × 900, 820 × 1180 and 390 × 844 before changes. The states include hover, search, galleries, lore, the book, configured products, cart and confirmation. The payment and content stages were sampled with 12 and 36 paired captures. Routing and loading improvements were checked against all 189 baseline captures.
- The final comparison had 177 matches in both pixels and captured metadata at the comparison threshold. Nine type-page captures changed only metadata. Three selected-cart or product captures had matching text and dimensions, with up to 0.42% of pixels varying across runs. The normal payment confirmation matched at all three widths. A separate legacy-cart test without a matching payment reference showed the new instruction to review the remaining cart.
- Visible additions are limited to conditional notices for unavailable saved options, price changes, and recovery, a new standalone story page using existing styles, and a genuine missing-page state. Storefront checkout states were compared using synthetic responses. Hosted provider interfaces were outside those captures.

## Commands and results

| Command or check | Result |
| --- | --- |
| `npm run validate` and `npm run build` | Passed. Built 25 product records, three collections and four stories. All 280 output files had identical hashes across two builds. |
| `npm test` | 18 passing tests. Includes content mutations, payment recovery, interrupted legacy Stripe writes, and invalid auth. |
| `npm run test:browser` | Six passing browser scenarios. Uses disposable fictional records so routine catalogue changes do not invalidate the scenarios. |
| `npm audit --audit-level=high` | Zero reported vulnerabilities after the lockfile change. |
| `wrangler d1 migrations apply ORDER_DB --local` | Both migrations passed on local D1. |
| `wrangler pages functions build functions` and `wrangler deploy --dry-run` | Pages Functions and the recovery Worker bundled locally. |
| `main` checkout verification scripts | 50 safety checks and 16 preview tests passed. Existing checks informed the replacement coverage for durable checkout and legacy recovery. |

The first keyboard-lore test focused the story container on a card whose native button owns keyboard activation. The corrected test exercises that button and verifies that focus returns after Escape. A broader accessibility audit found a mismatch between visible text and accessible names in the shared brand link, book and standalone lore cards. Those names were corrected without changing their appearance.

## Performance

Cold local Chromium shop loads blocked external requests and used the same viewports. These figures are body bytes before transfer compression. LCP varies on the local test machine and does not represent production field data.

| Viewport | Shop images on `main` | Shop images on this branch | JavaScript on `main` | JavaScript on this branch |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 | 76.96 MiB | 2.08 MiB | 156 KiB | 193 KiB |
| 390 × 844 | 50.37 MiB | 0.27 MiB | 156 KiB | 193 KiB |

Most image savings came from the previous branch work. The follow-up reserves the shop grid and pre-renders filters and the cart link. In comparable local runs the shop's median CLS went from 0.238 to 0 on desktop and from 0.819 to 0 on mobile. The storefront still sends a full shared catalogue to the browser, which raises script bytes relative to `main`.

## Release boundaries

Production checkout requires two correctly bound D1 databases and both migrations, separate provider keys and verified webhooks for Preview and Production, the scheduled Worker, Resend delivery events, Cloudflare Access and the independent monitor. Run real sandbox flows on the deployed host before production use, including paid orders during a mail outage. Hosted PayPal widget appearance, cross-browser visual parity and live alert delivery were outside the local test setup. No plans were upgraded and no live payments, mail, deployments or migrations were run. GitHub verification passed on the implementation commit. The automatic Cloudflare Pages preview reported a build failure on both the starting branch and the implementation commit. GitHub exposes the check result and a dashboard link. The detailed logs require access to the Cloudflare project. The Node.js version is now pinned in the repository for Pages and GitHub Actions. See the [checkout guide](CHECKOUT-GUIDE.md) for configuration and rollback.
