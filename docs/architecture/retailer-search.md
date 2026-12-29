# Owner and retailer operations

## Prepare the database

1. Create or use a **Free** Neon project. Use a disposable branch for the first migration test. Keep the administrative connection in a trusted shell or an ignored `.env.local`.
2. Run `npm run db:migrate`. From the [pinned catalog checkout](hardware-catalog.md#import-workflow), run `npm run catalog:import` against the same database. The app serves the bundled sample publicly by default, but private live search reads the imported canonical records. Every search lease references a real catalog row.
3. Obtain your immutable GitHub ID using `gh api user --jq .id` while signed in to the intended account. As administrator, add its decimal value to `authorized_owner.github_id`. The database allows one enabled owner row. To rotate owners, first disable the row and revoke existing sessions, then review the old account and selections before changing the authorized identity.
4. Provision a dedicated PostgreSQL login for the private app with a generated password. Keep it out of administrator or write-capable roles. Use its Neon pooled PostgreSQL connection string for `PRIVATE_DATABASE_URL`. The Phase 2 public catalog reader stays independent and is optional for the bundled sample.

Example grants for a privately created role named `rigpilot_private`. Apply them as administrator in the application database. Confirm the private role cannot modify `authorized_owner`, write catalog rows, or access migration metadata. Database owners and other inherited grants must be considered when testing privileges.

```sql
GRANT USAGE ON SCHEMA public TO rigpilot_private;
GRANT SELECT ON authorized_owner, catalog_components TO rigpilot_private;
GRANT SELECT, INSERT, UPDATE, DELETE ON auth_user, auth_account, auth_session,
  auth_verification, retailer_search_cache, owner_build_offer TO rigpilot_private;
GRANT SELECT, UPDATE ON retailer_control TO rigpilot_private;
GRANT SELECT, INSERT, UPDATE ON retailer_usage_window TO rigpilot_private;
GRANT SELECT, INSERT ON retailer_reservation TO rigpilot_private;
ALTER ROLE rigpilot_private SET statement_timeout = '4500ms';
ALTER ROLE rigpilot_private SET idle_in_transaction_session_timeout = '5000ms';
```

For local migration rehearsal use `npm run db:local` and the embedded PostgreSQL tests. The application runtime driver connects to Neon PostgreSQL using the pooled URI. Review recovery on a disposable branch before any production migration. No migration is run during a production or preview build.

## Configure GitHub OAuth first

1. Under **GitHub Settings → Developer settings → OAuth Apps**, register a dedicated OAuth App. Use `https://rigpilot-ai.netlify.app` for the homepage and `https://rigpilot-ai.netlify.app/api/auth/callback/github` for the callback. Use a separate OAuth App with `http://localhost:3000/api/auth/callback/github` for local Next development. Enable no extra scopes or device flow. [GitHub OAuth registration](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app)
2. Set `AUTH_BASE_URL` to the exact origin, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` to the OAuth App values, `OWNER_GITHUB_ID` to the configured numeric account ID, and `AUTH_SECRET` to a random secret of at least 32 characters. Generate a secret privately with your password manager or `openssl rand -hex 32`. Keep it out of logs and commits.
3. Add `PRIVATE_DATABASE_URL` for the restricted role. In Netlify, set these variables in the **production Functions** environment. Keep Deploy Previews and branch deploys credential-free. Keep `DATABASE_ADMIN_URL` exclusively in your administrative shell.
4. Deploy in demo mode with `RETAILER_LIVE_ENABLED=false`. In Settings, verify the authorized login, refusal of another account, sign-out, and denial of private API reads without a session. Check that production cookies are Secure, HttpOnly and SameSite=Lax and that normal navigation gets a nonce CSP. Only local Next development supports an HTTP loopback OAuth origin.

## Enable SerpApi Free

1. Create a dedicated **SerpApi Free** account and confirm its 0 USD monthly price. Use the account's private API key as `SERPAPI_API_KEY`. Do not enable a paid subscription, automatic early renewal, or paid credits.
2. Confirm the database roles, OAuth checks, and pinned import above. Set `RETAILER_LIVE_ENABLED=true` in the production Functions environment, then sign in and enable retailer requests in Settings. Either switch disables live lookups. The Settings switch is checked again inside every reservation.
3. Keep `RETAILER_HOURLY_REQUEST_LIMIT=20`, `RETAILER_MONTHLY_REQUEST_LIMIT=200`, and `RETAILER_MAX_RESULTS=16` or configure lower limits. The app caps supported configurations at 20 per hour, 200 per month, and 24 result rows. There are zero AI calls and no scheduled searches.
4. In the owner Deal Finder, find an imported component, enter a ZIP if wanted, inspect filters, and deliberately search. This uses at most one Shopping request and one Immersive Product lookup. The free Account API verifies the key, plan price, and upstream allowance without using a search credit. A cached normalized match can return without contacting SerpApi. [SerpApi pricing](https://serpapi.com/pricing) · [Free Account API](https://serpapi.com/account-api)

SerpApi currently lists **250 searches per month** and **50 per hour** for Free. Its monthly allowance renews on its subscription cycle. RigPilot counts every reserved shopping request attempt, including cached, failed or ambiguous network outcomes, in its own UTC calendar hour and month. There is no automatic retry or pagination. A database row lock protects the lease and counter updates across processes. At most two searches can run concurrently. Search responses have bounded size and a 6.5-second upstream timeout per call. Upstream 429 or exhausted balances suspend outgoing work for a short cooldown. Resolve the upstream limit before retrying. [SerpApi quota FAQ](https://serpapi.com/faq)

## Results and retention

Retailers are identified by exact permitted hosts and constrained product paths. SerpApi may return only a Google product-page link. Where matching evidence supports it, the app uses one documented Immersive Product request for direct retailer links. It never follows retailer URLs server-side. Shopping titles, model numbers, and explicit generation or capacity conflicts determine exact, probable, ambiguous, or rejected outcomes. A model or GTIN needs reliable catalog evidence. The current response path has no dependable GTIN field, so comparisons use name, part numbers, and variant evidence where present. Probable matches require active owner confirmation. Ambiguous matches cannot be assigned.

When the source omits seller or condition, the app keeps them unknown. Use the explicit unknown condition and unverified seller controls if you want to inspect those results. A shopping location is search context and does not confirm ZIP-specific home delivery. Generic free-delivery text is conditional, even when it mentions a delivery date. The current adapter does not receive dependable per-offer ZIP validation and therefore cannot confirm free home delivery on its own. A strict free-delivery filter may show zero matches. Check the separate shipping-review results, then verify at checkout.

Cents are parsed from explicit USD strings. Prices with foreign currencies, installments, malformed numbers, or missing amounts are excluded. Reported original prices and tax or delivery quotes are shown as provider claims. Delivered subtotals need eligible, known shipping. Manual Builder shows known costs, unresolved totals, quantities, grouped retailers, and an optional tax estimate on the parts subtotal. Check final tax, order-level minimums, shipping, and availability at checkout.

The default `RETAILER_RESULT_RETENTION=none` stores no normalized provider results. Active leases still deduplicate work. Signed, short-lived selection tickets allow owner assignment in the current browser tab. Tab-memory quotes are cleared by a full reload or sign-out. User-entered offers are saved in the private database, clearly labeled unverified, and remain available when the API is disabled or exhausted. Their retailer URLs are never fetched.

SerpApi's terms restrict copying or exploiting its service and note third-party rights in returned material. The feature shows attributable offer facts to the authenticated owner and excludes raw responses, storefront images, reviews, and public redistribution. After reviewing applicable permissions, `RETAILER_RESULT_RETENTION=normalized` optionally allows an owner-selected cache TTL up to 900 seconds and private selected-quote retention until expiration. Expired results are excluded from reads and purged on later administrative or search activity. To stop retention, revert to `none` and clear prior provider snapshots with the administrator. The app never stores the raw Account API response or API keys. [SerpApi legal terms](https://serpapi.com/legal) · [Shopping API](https://serpapi.com/google-shopping-api) · [Immersive Product API](https://serpapi.com/google-immersive-product-api)

Phase 7 watch refreshes reuse this interactive path and can consume up to two outbound searches. The long-term private history records owner observations and receipts. The existing adapter retention switch only governs its short-lived cache and selected quotes. [Private price history and alerts](private-tracking.md)

## Troubleshooting

- **No imported parts.** Verify the pinned catalog import reached the same database as `PRIVATE_DATABASE_URL`. The public bundled sample can work independently.
- **No matching offers.** A location may be rejected upstream, or the listing may omit exact model, condition, seller, or direct product URL data. Review filters and evidence. Live failures show an error and never fall back to fixture prices.
- **No Free-plan allowance.** Check the dedicated account's plan and renewal date. Wait for reset, or enter a price manually. Changing the local UTC window cannot increase the upstream allowance.
- **Disable access immediately.** Turn off retailer requests in Settings or set `retailer_control.enabled=false` administratively. Turn off `RETAILER_LIVE_ENABLED` in Netlify for a deployment-level stop. To revoke owner access, disable the owner row and remove that owner's sessions as administrator.
- **Slow or unavailable database.** Verify the pooled private role DSN, permissions, and Neon Free limits. Requests fail closed, while catalog sample browsing and demo offers remain available.

The owner can record exact checked order terms independently of search. These records neither request prices nor imply shared shipping across marketplace sellers. See [bundle and cart conditions](streamlined-builder.md#bundles-and-cart-estimates).
