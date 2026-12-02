# Checkout, paid orders, and recovery

The storefront stores a private order snapshot before PayPal or Stripe can accept payment. The dashboard shows verified paid orders independently of email. Merchant and customer notifications have separate queues and delivery statuses. The Worker checks pending payments and retries mail every five minutes. Bounded provider sweeps also recover refunds, reversals and disputes missed by webhooks.

## Cloudflare Pages preview

The existing `gloamweald` project builds `main` as a static site with `exit 0`. The refactor needs a Node build to generate `dist/src/catalogue-data.js` before Pages bundles its Functions. Build command, root and output directory are project settings shared by Git builds. Leave those settings on the existing project as they are while production uses the static branch. [Cloudflare build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Pages project configuration](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/edit/)

### Preview on the existing project without changing its build settings

1. In **Workers & Pages → gloamweald → Settings → Build → Branch control**, confirm **Production branch** is `main`. In **Deployments**, record the current successful production deployment ID. Leave that deployment available for rollback.
2. From the repository root, check out the updated `codex/refactor-gloamweald` branch and use the Node version in `.nvmrc`. Run the following commands in order. If your terminal needs Cloudflare authentication, run `npx wrangler login` after `npm ci` and before the deploy command.

   ```sh
   npm ci
   npm run build
   npx wrangler pages deploy dist --project-name=gloamweald --branch=codex/refactor-gloamweald
   ```

   Wrangler uploads the generated `dist` directory and bundles the repository-root `functions/` separately. Run the command from the repository root. The dashboard's drag-and-drop uploader cannot compile that Functions directory. [Cloudflare manual uploads for Git-integrated projects](https://developers.cloudflare.com/pages/get-started/direct-upload/)
3. In **Deployments**, confirm the new deployment is marked **Preview**, then open its deployment-specific `<hash>.gloamweald.pages.dev` URL. Check the storefront, an existing product URL and `/api/checkout-config`. A preview with no sandbox settings should serve the storefront with payment providers disabled. The automatic Git check on `gloamweald` can still report a failure from its separate `exit 0` build. [Cloudflare preview deployments](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

For sandbox payments, select **Preview** in the project's Settings environment selector. In **Variables and Secrets**, set `ORDER_MODE=test`, `CATALOG_PREVIEW_CHECKOUT=true`, and `PAYPAL_ENV=sandbox`. Add only the sandbox or test provider secrets from the setup steps below. In **Bindings → Add → D1 database**, name the binding `ORDER_DB` and select the migrated test database with a `test` environment marker. Redeploy the Preview after saving the settings. Use the preview URL for sandbox webhooks. [Cloudflare Pages bindings](https://developers.cloudflare.com/pages/functions/bindings/)

### Use a separate project for automatic Git builds

In **Workers & Pages → Create application → Pages → Import an existing Git repository**, select `inkedfae/gloamweald` and create a free project named `gloamweald-staging` or another available name. Keep it on its Pages hostname. Use the settings below in **Set up builds and deployments**.

| Setting | Value |
| --- | --- |
| Production branch of the new staging project | `codex/refactor-gloamweald` |
| Framework preset | None |
| Root directory (advanced) | Blank, which selects the repository root |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Build environment variable `NODE_VERSION` | `24.22.3`, matching `.nvmrc` |

Save and deploy. This builds the branch on the staging project's `pages.dev` hostname with no live payment credentials or database bindings. To test sandbox checkout there, create `qa/gloamweald-checkout` from the same commit. In the staging project's **Settings → Build → Branch control → Preview deployments**, select **Custom branches** and include `qa/gloamweald-checkout`. Configure the staging project's Preview settings as above, then push the QA branch and use its `<hash>.<staging-project>.pages.dev` URL. The app enables sandbox checkout on a Pages Preview hostname. [Cloudflare Git setup](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Branch deployment controls](https://developers.cloudflare.com/pages/configuration/branch-build-controls/)

### Production cutover and rollback

For a future approved cutover, record the current static build settings and successful production deployment ID. Pause automatic production deployments during the switch. Once `main` contains the refactor and its preview has passed acceptance, use the root, build command, output directory and Node settings above on `gloamweald`, keeping `main` as its production branch. Verify the production bindings before triggering the new production build. A rollback uses **Deployments → the previous successful production deployment → Rollback to this deployment**. Restore the saved static build settings before rebuilding a static revision of `main`. If the refactored checkout has accepted payments, pause payments before rolling back to the old checkout and keep D1 and the recovery Worker running. [Cloudflare Pages rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/)

## One-time setup on free plans

1. In Cloudflare, create Free D1 databases for live and test orders when configuring the respective environments. Apply [0001_orders.sql](migrations/0001_orders.sql), [0002_payment_adjustments.sql](migrations/0002_payment_adjustments.sql), and [0003_financial_review.sql](migrations/0003_financial_review.sql) in order to each database, then bind each as `ORDER_DB` in its corresponding Pages environment. After applying the migrations to new databases, use the SQL console to run `INSERT INTO order_environment VALUES (1, 'live');` in the production database and `INSERT INTO order_environment VALUES (1, 'test');` in the preview database. This prevents an accidentally swapped binding from accepting checkout. The same live database binds to the scheduled Worker. Keep database IDs and provider credentials for Preview and Production separate.
2. In Pages Preview, set `ORDER_MODE=test`, `CATALOG_PREVIEW_CHECKOUT=true`, and `PAYPAL_ENV=sandbox`. In Production, set `ORDER_MODE=live`, `PAYPAL_ENV=live`, and leave `CATALOG_PREVIEW_CHECKOUT` unset. Set the matching PayPal app credentials and Stripe credentials per environment. See [.env.example](.env.example). Preview emails are skipped unless a dedicated test recipient and test mail configuration are supplied.
3. Register the webhook endpoints on the corresponding live or preview hostname. PayPal uses `/api/paypal-webhook`. Subscribe to `CHECKOUT.ORDER.APPROVED`, `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.PENDING`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED`, `CUSTOMER.DISPUTE.CREATED`, `CUSTOMER.DISPUTE.UPDATED`, and `CUSTOMER.DISPUTE.RESOLVED`. Put the webhook ID in `PAYPAL_WEBHOOK_ID`. Stripe uses `/api/stripe-webhook`. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn`, and `charge.dispute.funds_reinstated`. Put the signing secret in `STRIPE_WEBHOOK_SECRET`.
4. Keep the existing Resend sender. On the live Resend account, add `/api/resend-webhook` for delivery, delay, bounced, failed and suppressed events. Set `RESEND_WEBHOOK_SECRET` in Pages. The Free plan has one webhook endpoint. If it is already in use, retain that integration and route its authenticated order delivery events to this handler before relying on dashboard delivery status.
5. In Cloudflare Access, protect `gloamweald.com/orders-admin*` with an identity provider with MFA and a policy allowing only your account. Set `ORDER_ADMIN_HOST`, `ORDER_ADMIN_EMAIL`, `ACCESS_TEAM_HOST`, and `ACCESS_AUDIENCE` in Production. Only the specified host and a valid token for that identity and audience can access application data.
6. Copy [the Worker configuration](workers/wrangler.example.toml) to `workers/wrangler.local.toml`. Enter the live database ID. Set the matching PayPal and Stripe credentials, `RESEND_API_KEY` and `CONTACT_EMAIL`, and optionally the verified `RESEND_FROM` and `PAYPAL_MERCHANT_ID` on the Worker using Cloudflare secrets or dashboard settings. The Worker uses authenticated provider APIs and requires no public route. Give the Worker read access to Stripe Checkout Sessions and Events, and give the PayPal app access to capture and dispute details. An authenticated admin recheck also needs Stripe Payment Intents, Charges and Disputes. Set `ORDER_RECONCILE_FROM` to a UTC timestamp around cutover. Stripe lists events up to 30 days old, so the Worker flags gaps it can no longer recover automatically. Once the bindings are ready, run `npm ci` and `npm run build` from the repository root before `npx wrangler deploy --config workers/wrangler.local.toml`. The Worker uses the generated site settings for care links in emails.
7. Set up an independent heartbeat check on the [Healthchecks.io Free tier](https://healthchecks.io/pricing/) or an existing compatible monitor. Use a five-minute interval with enough grace for a late invocation. Put the private ping URL in the Worker secret `ORDER_HEARTBEAT_URL`. A failed check or outstanding case triggers an alert through the monitor’s own delivery channel. Pick a channel you check independently of Resend. Watch the first few successful runs before switching live traffic.

Apply D1 migrations using your configured database and migration file. The Worker config supports `npx wrangler d1 migrations apply ORDER_DB --config workers/wrangler.local.toml --remote` after you verify the bound database name and ID. Use `--local` for local testing.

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
