# Checkout, paid orders, and recovery

The storefront stores a private order snapshot before PayPal or Stripe can accept payment. The dashboard shows verified paid orders independently of email. Merchant and customer notifications have separate queues and delivery statuses. The Worker checks pending payments and retries mail every five minutes. Bounded provider sweeps also recover refunds, reversals and disputes missed by webhooks.

## Cloudflare Pages preview

The `gloamweald` project builds from the repository root. It runs `npm run build` and publishes `dist`. The build generates the catalogue used by the storefront and Pages Functions. Use the Node version in [.nvmrc](.nvmrc). [Cloudflare build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/)

Push changes to a feature branch. Open its **Cloudflare Pages** check on GitHub or select the deployment under **Workers & Pages → gloamweald → Deployments**. Confirm the deployment is marked **Preview** and that it matches the commit you want to test. Use its deployment-specific `pages.dev` URL to review the storefront. A preview without sandbox settings serves the storefront with payments disabled. [Cloudflare preview deployments](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

### Manual preview fallback

If the Git preview is unavailable, run these commands from the repository root. Use a preview branch name. If Wrangler needs authentication, run `npx wrangler login` before deployment.

```sh
npm ci
npm run build
npx wrangler pages deploy dist --project-name=gloamweald --branch=qa/gloamweald-checkout
```

Wrangler uploads `dist` and bundles the repository’s `functions/` directory. Confirm the result is marked **Preview** in Cloudflare. [Cloudflare manual uploads for Git-integrated projects](https://developers.cloudflare.com/pages/get-started/direct-upload/)

### Sandbox payments

In Pages, use the **Preview** environment. Set `ORDER_MODE=test`, `CATALOG_PREVIEW_CHECKOUT=true` and `PAYPAL_ENV=sandbox`. Add the matching test credentials and bind the migrated test database as `ORDER_DB`. Verify that the database has a `test` environment marker and that sandbox webhooks target the preview hostname. Redeploy the preview after changing settings. [Cloudflare Pages bindings](https://developers.cloudflare.com/pages/functions/bindings/)

### Production release and rollback

Production deploys from `main`. Review the branch preview and confirm the production bindings before approving a merge. Save the current successful production deployment ID for rollback.

To restore that deployment, use **Deployments → the saved production deployment → Rollback to this deployment**. If a rollback changes the checkout version, pause payments during the switch and keep D1 and the recovery Worker running so existing payments can still be reconciled. [Cloudflare Pages rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/)

## One-time setup on free plans

1. In Cloudflare, create Free D1 databases for live and test orders when configuring the respective environments. Apply the [numbered migrations](migrations/) in order to each database, then bind each as `ORDER_DB` in its corresponding Pages environment. After applying the migrations to new databases, use the SQL console to run `INSERT INTO order_environment VALUES (1, 'live');` in the production database and `INSERT INTO order_environment VALUES (1, 'test');` in the preview database. This prevents an accidentally swapped binding from accepting checkout. The same live database binds to the scheduled Worker. Keep database IDs and provider credentials for Preview and Production separate.
2. In Pages Preview, set `ORDER_MODE=test`, `CATALOG_PREVIEW_CHECKOUT=true`, and `PAYPAL_ENV=sandbox`. In Production, set `ORDER_MODE=live`, `PAYPAL_ENV=live`, and leave `CATALOG_PREVIEW_CHECKOUT` unset. Set the matching PayPal app credentials and Stripe credentials per environment. See [.env.example](.env.example). Preview emails are skipped unless a dedicated test recipient and test mail configuration are supplied.
3. Register the webhook endpoints on the corresponding live or preview hostname. PayPal uses `/api/paypal-webhook`. Subscribe to `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.PENDING`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED`, `CUSTOMER.DISPUTE.CREATED`, `CUSTOMER.DISPUTE.UPDATED`, and `CUSTOMER.DISPUTE.RESOLVED`. Put the webhook ID in `PAYPAL_WEBHOOK_ID`. Stripe uses `/api/stripe-webhook`. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn`, and `charge.dispute.funds_reinstated`. Put the signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Keep the existing Resend sender. On the live Resend account, add `/api/resend-webhook` for delivery, delay, bounced, failed and suppressed events. Set `RESEND_WEBHOOK_SECRET` in Pages. The Free plan has one webhook endpoint. If it is already in use, retain that integration and route its authenticated order delivery events to this handler before relying on dashboard delivery status.
5. In Cloudflare Access, protect `gloamweald.com/orders-admin*` with an identity provider with MFA and a policy allowing only your account. Set `ORDER_ADMIN_HOST`, `ORDER_ADMIN_EMAIL`, `ACCESS_TEAM_HOST`, and `ACCESS_AUDIENCE` in Production. Only the specified host and a valid token for that identity and audience can access application data.
6. Copy [the Worker configuration](workers/wrangler.example.toml) to `workers/wrangler.local.toml`. Enter the live database ID. Set the matching PayPal and Stripe credentials, `RESEND_API_KEY` and `CONTACT_EMAIL`, and optionally the verified `RESEND_FROM` and `PAYPAL_MERCHANT_ID` on the Worker using Cloudflare secrets or dashboard settings. The Worker uses authenticated provider APIs and requires no public route. Give the Worker read access to Stripe Checkout Sessions and Events, and give the PayPal app access to capture and dispute details. An authenticated admin recheck also needs Stripe Payment Intents, Charges and Disputes. Set `ORDER_RECONCILE_FROM` to a UTC timestamp around cutover. Stripe lists events up to 30 days old, so the Worker flags gaps it can no longer recover automatically. Once the bindings are ready, run `npm ci` and `npm run build` from the repository root before `npx wrangler deploy --config workers/wrangler.local.toml`. The Worker uses the generated site settings for care links in emails.
7. Set up an independent heartbeat check on the [Healthchecks.io Free tier](https://healthchecks.io/pricing/) or an existing compatible monitor. Use a five-minute interval with enough grace for a late invocation. Put the private ping URL in the Worker secret `ORDER_HEARTBEAT_URL`. A failed check or outstanding case triggers an alert through the monitor’s own delivery channel. Pick a channel you check independently of Resend. Watch the first few successful runs before switching live traffic.

Apply D1 migrations using your configured database and migration file. The Worker config supports `npx wrangler d1 migrations apply ORDER_DB --config workers/wrangler.local.toml --remote` after you verify the bound database name and ID. Use `--local` for local testing.

## Manage discount codes

In `/orders-admin`, open **Discount codes**. Enter a code and a whole percentage from 1 to 99. An optional expiry date lasts through the end of that day in Brisbane. Open an existing code to change its rate, set an expiry, or deactivate it. Customers can enter one code per order. The discount applies to merchandise, and free shipping uses the subtotal before the discount. Editing or deactivating a code keeps the saved rate on payments already in progress.

Before releasing this feature, apply [0004_discount_codes.sql](migrations/0004_discount_codes.sql) to the test database and then the live database through Wrangler's migration command above. Create test codes in the test dashboard. The production dashboard starts with no codes. Deploy the updated recovery Worker when releasing the feature so its order confirmations also show the discount line.

## Test and cut over

- Use distinct Stripe test keys, a PayPal sandbox app, and the test D1 database in Preview. Deploy a separate test Worker set to `ORDER_MODE=test`, with its own credentials and test recipient, to exercise the periodic jobs end to end.
- Place a sandbox order with each payment provider and watch its provider event, dashboard row, and queued notifications. Test again with mail unavailable and verify that the row still appears. See both providers’ webhook deliveries and compare references before moving traffic.
- During cutover, allow existing PayPal sessions to finish through the signed-token compatibility path. Paid legacy Stripe sessions can be recovered from provider records and paid line descriptions. Checkout details absent from historic provider records may require manual review.
- Keep the database and Worker running when rolling back display/content changes. For payment incidents, pause payments rather than switching back to a checkout that creates no durable order record. Use the provider dashboards and D1 Time Travel if recovery is needed. Free D1 retains seven days of point-in-time history.

## Fulfil an order

Open `/orders-admin` on the configured live host. Use the default view for orders awaiting fulfilment and payment or email issues. The order page includes the purchased options, prices, address, notes, separate emails, fulfilment status and optional tracking. “Verify with payment provider” reads the saved transaction, refunds and disputes without capturing funds. When the original provider reference is missing, enter it from the provider dashboard. The app only attaches it after the provider confirms that it belongs to the saved order. A verified win can release its own hold once other verified adjustments are clear. A partial refund, uncertain dispute outcome or conflicting saved reference needs provider-dashboard review before dispatch. Open the detail page to resend just the failed email.

If a request may have been accepted by Resend and the idempotency window has elapsed, check Resend activity before using resend. “Mark checked” records who reviewed the event. The event stays unresolved until it matches a verified order. Check the provider dashboard for ambiguous PayPal outcomes, a Stripe history gap, or an adjustment that still lacks a matching reference. An email already submitted during a financial hold remains in the delivery history. The queue will not retry it while the hold applies. During a Cloudflare or database outage, use the provider dashboards to identify settled payments and reconcile against the order dashboard when service returns.

## Free limits and private data

This setup requires no paid plans. Free Cloudflare quotas can temporarily stop requests or database work when exhausted. Keep usage alerts and the external heartbeat active. Resend Free allows 100 emails daily and 3,000 monthly. Each successful order normally uses two emails. A send failure or limit does not remove its order. Persistent or uncertain email failures remain in the dashboard for review.

Keep order data and exports private. Do not put real orders, tokens, provider payloads, secrets, or customer screenshots in GitHub. Choose an appropriate retention policy for paid orders and monitor D1 storage. The Worker prunes old uncharged expired attempts and email-event details on its schedule.

The recovery Worker skips financial operations for a provider whose credentials are absent and reports that configuration fault to the monitor in live mode. It still retries already recorded notifications. Keep existing order data and provider events through a rollback. Verify the scope of any D1 export, restrict access, and use Time Travel or a private backup for recovery. When upgrading an existing installation, apply all outstanding additive migrations before deploying either updated application component.


## Hosted acceptance

For a Git build, open **Deployments → View build log** and confirm `npm run build` completes before Pages bundles the Functions. The build should report `Built dist/.`. If it stops earlier, capture the first failing command and error with secrets removed. For a manual Wrangler preview, use the local build output and confirm Cloudflare labels the uploaded deployment **Preview**.

Keep Preview isolated during acceptance. Verify its D1 binding and `test` marker, then exercise Stripe and PayPal sandbox payments and cancellations. Confirm the paid snapshot and verified webhook in each case. Issue a sandbox partial refund or dispute, let the Worker recover a missed event, and check the hold. Confirm Resend delivery only to a designated test inbox, the separate test Access policy, and the independent monitor's successful and failing check paths.
