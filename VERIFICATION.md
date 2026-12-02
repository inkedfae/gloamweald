# Refactor verification

The reference is commit `171b22e93494f5621dc9a0194053beb097f8dfc8`.

| Original finding | Change and check |
| --- | --- |
| A new product could go directly on sale | Individual records default to draft. The browser check published a fixed-price earring with no length selector or app changes. |
| Cart items disappeared and could reappear | The cart now writes out unavailable lines and names them in a dismissible notice. A browser check archived a saved bracelet, opened its legacy URL, restored the catalogue, and verified the old cart entry stayed removed. |
| Collections required several registrations and stories required a product | A browser check published a new collection, linked a product from its record, and opened both a linked and a standalone story. The public sample lore card was removed. |
| Tests broke after routine edits and missed typos | Valid price, length, shipping, and product changes passed the checks. A separate invalid edit reported the filename and field for a publication typo, duplicate alias, missing collection, and missing story. |
| Shipping calculation and displayed copy diverged | A browser check changed standard shipping to $12.95. Both the cart amount and the delivery information changed from the one edit. |
| Card images loaded gallery-sized files | The build generated three width candidates. Cold initial shop requests fell from 76.94 to 2.05 MiB desktop and 50.35 to 0.25 MiB mobile in local Chromium. Original files stay available to galleries and enlarged views. |
| A payment could be lost to fulfilment after email failure | The test suite uses a real SQLite database for transactional behaviour with mocked provider requests. It covers database outages, interrupted and delayed payment, duplicate events, abandoned approvals, missing orders, complete and partial email failures, and a bounce. D1 migrations ran locally, and both Pages Functions and the scheduled Worker bundled with Wrangler. A local Pages smoke test verified product and collection routes, unauthenticated dashboard access denial, and exclusion of server-only files from the asset build. |
| Shared presentation was duplicated and checkout depended on shop code | Shared HTML is generated during the build. Cart, site navigation, shopping filters, product options, shipping, payment reconciliation, and notification delivery have separate modules. The cart and general pages load a small shared entry point. |

## Catalogue and visual comparisons

The 21 existing live products matched the reference in display order and 19 audited fields, including URLs, aliases, photos, descriptions, base pricing, options, publication and purchase flags, and lore. The four historic product records remain archived.

Chromium captured 63 routes and interaction states each at 1440 × 900, 820 × 1180, and 390 × 844 before implementation. The payment stage, content stage, optimised image stage, and final storefront stage were captured under the same conditions. The routes included existing product aliases and archived URLs. The states included shop filtering, hover, a gallery, the Weald cover and lore, the book, selected product options, and a populated cart and checkout status.

Of 189 paired final captures, 163 matched captured copy and had no pixel differences above the comparison threshold. Twelve differences were the expected Weald changes after removing the placeholder and generating the Bonelink product relationship. Eleven thumbnail comparisons differed by at most 0.37% with identical dimensions and copy. Three selected-state captures varied by at most 0.42% with identical dimensions and copy. Similar variation was observed before the content and image changes.

Live provider events, hosted payment widget appearance, live Access sign-in, external monitoring, and scheduled jobs need a configured sandbox deployment for acceptance. These local checks used synthetic customer details and sent no email or payments.
