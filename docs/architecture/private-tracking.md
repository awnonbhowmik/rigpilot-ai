# Private build and price tracking

Sign in through Settings to use My Builds, My Hardware, Purchase Tracker, Price Watchlist, Notifications, and Workspace Data. Visitors can use the credential-free planner and catalogs. The public dashboard continues to show demonstrations.

## Builds and inventory

Create a build from the current draft or an optimizer result, or enter a name and budget in My Builds. Builds hold component snapshots and quantities, locks, confirmed requirements, user evidence, the compatibility evidence version, and checked manual estimates. Edits create new revisions. Resuming a build loads a private draft in tab memory, which stays out of browser local storage. Save an explicit revision to carry changes to another device. A changed motherboard clears its previous BIOS and board revision in the resumed draft. Archived builds remain visible for reference. Deleting a build removes revisions and allocations and unlinks durable purchase records and watches.

Use My Hardware to record catalog parts, validated custom hardware, or named accessories. Accessories can be tracked and assigned independently of the optimizer's eight component categories. Explicit allocations reserve quantities in a database transaction. Reserved and installed stock can be reused by its existing assignment. Sold, retired, defective and reuse-disabled items cannot be selected. A saved build's assignments and retained purchases feed the optimizer. Additional inventory selections apply to generation only. The algorithm subtracts recorded spending from the confirmed acquisition allowance and prices additional units only. A save rechecks purchased and locked parts. An explicit unlock is a separate revision before replacing a locked snapshot.

## Purchases and budget

Enter USD cents through decimal currency fields and keep payment details in the retailer's system. Record statuses through delivery and installation. The paid amount is unit item charges times quantity, plus total shipping and tax, minus discounts and recorded refunds. Planned amounts remain estimates. Blank planned shipping and tax stay unknown. A paid status requires both actual charges. Returns and cancellations append quantity and refund events. Delivered inventory is unique per purchase, and a return cannot reduce inventory below its assigned balance. Cancellations of paid orders can retain unreimbursed fees in spending.

Build summaries show original and authorized ceilings, actual spending, outstanding planned charges, known remaining estimates, unpriced units, and projected cost when complete enough. Already-owned inventory adds no new cost. Delivered purchases that were added to inventory count once. An exclusive ceiling treats equality as an overage. Receipt spending includes the actual cash paid. Projected costs use selected estimate fields from the brief and may change with stock, checkout, and tax. Progress is measured by units of the selected configuration that are purchased or available for assembly.

## Price provenance and alerts

Each watch records an exact product, target and delivered ceiling, approved and excluded retailers, conditions, destination, and urgency. Micro Center is excluded. An explicit refresh uses existing owner authorization, retailer controls and persistent quota reservations. Each lookup can use up to two provider requests. The result stays in the tab and can be compared with exact-product history. The production catalog must hold a matching canonical ID for refreshed items.

Long-term entries come from owner observations and actual order receipts. The observation table requires owner-entered provenance for private rows. The existing Phase 3 retention switch governs its own optional short-lived cache and selected quotes. This phase adds no durable provider observations. SerpApi's terms and potential third-party rights warrant a separate license review before admitting another history source. [SerpApi legal documents](https://serpapi.com/legal)

Charts plot recorded observation times as points. They support 30 days, 90 days and full recorded history. Exact variant, retailer, seller and condition determine the series. Statistics describe the selected period and observed points. The chart displays purchase and observed prices separately when comparable. Confirm free home delivery for the destination ZIP. Unknown stock, shipping and stale quotes remain explicit. A target is an owner preference and gives no forecast.

Opt in under Notifications and run **Check alerts** to evaluate current stored evidence. Conditions include target, stock, verified free delivery, stale prices, over-budget known costs, and orders outstanding for seven days. Acknowledge or dismiss each alert, or clear the list. Event keys prevent repeat alerts for the same evidence while retained. Alerts do not use email, push services or a scheduler.

Netlify supports scheduled functions on Free, with a 30-second execution limit. Credit-based Free accounts also have a hard monthly usage ceiling. Scheduled provider searches would compete with interactive searches and require an additional authorization and quota policy. Phase 7 keeps monitoring manual. [Netlify scheduling](https://docs.netlify.com/build/functions/scheduled-functions/) · [Netlify plan credits](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/)

## Storage and deployment

Migration `0004_private_tracking.sql` adds owner scoping to saved builds and price observations, keeps legacy rows under their existing unowned keys, and adds revisions, inventory and allocation links, purchases and append-only adjustments, watches, and alerts. Composite keys prevent linking a build or inventory record across owners. A per-owner transaction lock serializes quantity and ledger changes. Owner lookups still check the configured GitHub identity and database session.

1. Verify a Free Neon project, existing owner GitHub OAuth, the intended production address, and the immutable owner ID. Use a separate database administrator connection to run `npm run db:migrate` against an approved staging database first. Review existing data and grants before applying the migration to production.
2. Keep the runtime role restricted and apply the following grants in the private database. Adjust the role name if needed. Keep existing Phase 3 and Phase 5 grants for their separate tables.
3. Set `AUTH_BASE_URL`, `AUTH_SECRET`, `OWNER_GITHUB_ID`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `PRIVATE_DATABASE_URL` for the production Functions context. Exclude admin credentials and private data from previews. Verify the GitHub callback URL is the exact production origin followed by `/api/auth/callback/github`.
4. Verify sign-in with synthetic records using **System readiness**. Confirm expected migrations, optimizer candidates, catalog source, private database, and remaining local retailer allowance.
5. If live lookups are required, import the relevant pinned catalog rows administratively, configure a dedicated Free SerpApi key, and verify local quota enforcement and the Settings kill switch. Keep the full import opt-in. The curated subset is sufficient for the optimizer's normal component IDs. [Catalog import and measurements](../archive/phase-6/catalog-readiness.md) · [Owner OAuth and retailer setup](retailer-search.md)

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_builds, inventory_allocation, owner_watch, owner_alert TO rigpilot_private;
GRANT SELECT, INSERT ON build_revision, owner_purchase_adjustment, price_observations TO rigpilot_private;
GRANT SELECT, INSERT, UPDATE ON owner_purchase, owner_inventory, tracking_preference TO rigpilot_private;
GRANT USAGE ON SEQUENCE price_observations_id_seq TO rigpilot_private;
```

The optional broad catalog used 65,994,752 bytes in a disposable database. The default uses 24 browsable parts and serves the attributed 131-part pool through the opt-in Optimizer pool tab. Part details can resolve either source. The private app loads bounded owner collections and uses no polling or background tasks. Hosted storage, compute, and egress depend on actual use. Neon currently documents 1 GB of PostgreSQL storage, 100 CU-hours, and 5 GB public network transfer per Free project. Measure the database after import before changing public catalog mode. [Neon plan limits](https://neon.com/docs/introduction/plans)

In local native PostgreSQL, the synthetic workstation created one build, two inventory items, one allocation, one purchase, four watches, and three observations. The ten tracking relations, including indexes and the two extended baseline tables, occupied 483,328 bytes. Across 20 warmed loopback reads, the private API returned 25,731 uncompressed bytes with 14.97 ms median and 18.87 ms p95 latency. This measurement includes the local session check and application response. Hosted compute and usage were not measured.

## Data portability and testing

Workspace Data exports versioned JSON and an observation CSV. The export includes revisions, allocations, purchases, adjustments, watches and preferences. Session data, raw provider responses and alert bodies are outside the archive. Preview and confirm imports before applying. Existing records retain their values. Links may be skipped when the related record already exists, and purchase-linked intake requires its original purchase in the same batch. A confirmed batch supports up to 500 new records and a JSON request smaller than 2 MiB. Larger archives can be split with their dependencies intact. Save backups only on a device you trust.

Ordinary Playwright runs cover credential-free pages. Run the optional owner browser scenario using local PostgreSQL binaries and synthetic identities. The fixture creates a disposable loopback cluster and exercises the documented private role grants. The script creates two owner sessions through the real session engine and mocked GitHub exchanges. It launches a loopback-only app with retailer and cloud inference switched off.

```sh
node --import tsx scripts/testing/owner-workspace.mts /path/to/postgresql/bin
```

In a second shell, set `RIGPILOT_OWNER_E2E_FIXTURE` to the path printed by the fixture and run `npx playwright test tests/e2e/private-workspace.spec.ts -g 'owner plans'`. Use a fresh fixture for each run.

Phase 8 can add benchmark observations with source, version, workload, unit and comparable platform details. Record electricity rates and observed workload draw separately, with dates and applicable regions, so estimated ownership cost stays separate from receipt spending.

Version 2 database-backed workspace exports also include existing systems, personal benchmark aggregates, energy profiles and ownership scenarios. Older version 1 tracking archives are accepted. Rehearse restoration in a disposable workspace before production. [Backup and recovery](../production/deployment.md#recovery-and-maintenance)

The active draft protects parts with active purchases before saving, and the server continues to enforce the purchase and revision guards. Stored order estimates use manually checked facts in the existing build settings.

[Phase 13 shopping and acquisition](smart-shopping.md) documents the active build view, retailer groups, protected units, price checks and purchase targets.
