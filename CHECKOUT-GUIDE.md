# Gloamweald checkout and payments

## Edit prices and shipping

- Change product prices in [the catalogue](src/product-catalog.js). `lengthPrices` contains each full AUD base price. The server adds the selected clasp, extender and pendant modifiers from that same catalogue.
- Change delivery prices in [shipping.js](src/shipping.js). Edit the Australian standard and express `baseAmount` values, `FREE_STANDARD_THRESHOLD`, or the express `upgradeAmountAtFreeStandard`. Test an order below the threshold and one exactly at the threshold. The cart estimate and payment server both use this file.
- International addresses use the quote enquiry. The server requires an Australian shipping address for paid Australian shipping and validates the shipping option, product IDs, and selected options before creating a payment.

## Configure payment providers

In Cloudflare, open **Workers & Pages → Gloamweald → Settings → Variables and Secrets**. Choose **Preview** for test credentials or **Production** for live credentials before saving. Rebuild the corresponding deployment after changes.

| Setting | Preview | Production |
| --- | --- | --- |
| `CATALOG_PREVIEW_CHECKOUT` | Set to `true` | Leave unset |
| `PAYPAL_ENV` | `sandbox` | `live` |
| `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` | Sandbox REST app values from one PayPal app | Live REST app values from one PayPal app |
| `STRIPE_SECRET_KEY` | Stripe test key | Stripe live key |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the test webhook endpoint | Signing secret for the live webhook endpoint |
| `RESEND_API_KEY` | Needed when testing order email delivery | Key with permission to send order emails |
| `CONTACT_EMAIL` | Order notification address. Required when testing email delivery | Inbox that receives orders and customer replies |
| `RESEND_FROM` | Sender on a verified Resend domain for delivery tests | Sender on the verified sending domain |
| `CHECKOUT_TEST_EMAIL` | Dedicated inbox to receive both test order emails. Leave unset to skip them | Leave unset |

Store PayPal and Stripe secrets and the Resend key as **Secrets**. Keep credentials out of GitHub, product files, frontend code and screenshots. The PayPal Client ID is public and is the only provider credential the browser needs. [The environment template](.env.example) lists the variable names.

For Stripe, register `/api/stripe-webhook` on the corresponding Cloudflare hostname in Stripe Dashboard. The live endpoint is `https://gloamweald.com/api/stripe-webhook`. Subscribe to `checkout.session.completed` and, if delayed payment methods are enabled, `checkout.session.async_payment_succeeded`. Each webhook destination has its own signing secret. Save the secret from that specific destination in the matching Cloudflare environment.

## Verify a change safely

1. Run the two commands in the [README](README.md). The tests use mocked providers.
2. Use a Cloudflare Preview URL with sandbox checkout enabled. For a local test with Wrangler, put preview credentials in a root `.dev.vars` file and run `npx wrangler pages dev . --binding CATALOG_PREVIEW_CHECKOUT=true`. Git ignores `.dev.vars`.
3. Add a piece with options, adjust it in the cart, and confirm the price and selection summary. Try Australian standard and express delivery and the international quote path.
4. Complete a PayPal sandbox payment and a Stripe test payment. Confirm each provider’s payment state and the order details. If you enabled email testing, verify both emails arrive in the test inbox and show the correct options, payment reference, and shipping address.
5. After publishing, check that the live cart shows the expected providers and rates. A live purchase uses real money and should be placed only when you intend to place an order.

## Payment and order records

- PayPal capture checks the signed order, its PayPal ID and environment, and the provider’s completed capture amount and currency before sending order emails.
- Stripe’s success page checks the Checkout Session with Stripe. The signed webhook sends order emails for paid sessions. For a large order, it retrieves the paid items from Stripe to preserve the full order in both emails. Email idempotency keys and Stripe delivery markers help protect against duplicate sends on retries.
- If payment succeeded but an email is missing, confirm the payment and order reference in the provider dashboard before retrying fulfilment or asking the customer to pay. Check the Cloudflare function logs, Stripe webhook deliveries, and Resend activity for that order. Keep customer addresses, payment references and order tokens out of public support threads.
- If you replace a credential, update the matching Cloudflare environment and verify it before revoking the previous one. Rotating the PayPal client secret invalidates outstanding signed PayPal checkout tokens. Schedule that change when there are no PayPal checkouts in progress.
