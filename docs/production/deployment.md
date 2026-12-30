# RigPilot production deployment

Production at [rigpilot-ai.netlify.app](https://rigpilot-ai.netlify.app) works in credential-free mode. Activate hosted capabilities in order. Use synthetic data through staging and verify owner isolation before uploading personal records. The application uses a single Next.js deployment and one PostgreSQL database with separate roles. The public health response never checks PostgreSQL or calls a provider.

## Prepare the release and accounts

1. Keep the existing GitHub repository and visibility. Use `main` for production and review pull requests with the validation and Netlify checks. The version endpoint is `GET /api/health`. Match its `revision` to the GitHub commit and the published Netlify deploy. The public mode describes the anonymous experience. Private status is available from Settings after sign-in.
2. Keep the Netlify team on Free. Link the repository, set production to `main`, and use `npm run build`, publish directory `.next`, and Node 24 as committed in `netlify.toml`. Use the native Next.js adapter. Compare the actual deploy log, branch and revision to the expected configuration. Keep Deploy Previews and branch deploys credential-free.
3. Create or select a dedicated Neon **Free** project and database. Use a disposable branch or local database first. Record the current deployment, take and verify a backup, and rehearse the migration and access changes. Use a direct admin connection for migrations, imports and backups and a pooled private login for the application. Keep administrative credentials out of Netlify. [Netlify Next.js integration](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/) · [Neon connection modes](https://neon.com/docs/connect/connection-pooling)

## Apply the schema and provision roles

Run the following locally on a disposable database first. On hosted PostgreSQL run them only after explicit owner authorization and review of the recovery procedure. The migration command is independent of the build and app startup. It preserves earlier records. At this release the expected schema ends at `0005_performance_ownership`.

```sh
npm ci
npm run db:migrate
```

Set `DATABASE_ADMIN_URL` in the trusted shell or a protected local environment file for administrative commands. Run the role steps from a trusted `psql` session against the dedicated app database. Create login roles using SQL, without admin, superuser, owner, or inherited memberships. Provision their passwords interactively through the protected session. If roles already exist, inspect their grants rather than recreating them.

```sql
CREATE ROLE rigpilot_catalog_reader LOGIN;
CREATE ROLE rigpilot_private_runtime LOGIN;
\password rigpilot_catalog_reader
\password rigpilot_private_runtime
ALTER ROLE rigpilot_catalog_reader SET statement_timeout = '4500ms';
ALTER ROLE rigpilot_private_runtime SET statement_timeout = '4500ms';
ALTER ROLE rigpilot_private_runtime SET idle_in_transaction_session_timeout = '5000ms';
```

The grant audit flags schema creation privileges inherited from `PUBLIC`. If this is an older **dedicated** database and the audit reports that privilege, review which users depend on it before revoking it. Keep migration access confined to the admin login. Ensure both runtime logins have `CONNECT` on the dedicated database. The version-controlled allowlist grants the reader only the catalog and public aggregates. The private login gets required session, quota, and owner-record operations. It gets neither administrative imports nor owner configuration writes.

```sh
node --import tsx scripts/database/production.ts --apply-grants
node --import tsx scripts/database/production.ts
```

The read-only audit reports missing relations, required indexes, the expected migration, journal coverage, grants, owner registration, catalog count and dataset revisions. It reports fixed diagnostics without DSNs, passwords or owner IDs. Fix incorrect grants at their source and repeat the audit. In staging also connect as each runtime login to verify the negative permissions. Do not deploy either runtime with the administrative role. To rehearse locally, use `npm run db:local -- --directory /path/to/disposable` and run the grant audit with `--local /path/to/disposable` after creating the roles there. The integration test builds an earlier populated schema and applies the remaining migrations.

## Import the canonical catalog and optional benchmarks

Check out the exact revision recorded in `data/catalog/manifest.json`. Preserve attribution and notices. The complete import is an explicit administrator operation. Prefer the curated selection first if time or storage headroom is uncertain. The optimizer can request a bounded slice of the imported database after sign-in, and otherwise uses the curated local pool.

```sh
npm run catalog:dry-run -- --full --source /path/to/pinned-opendb
npm run catalog:import -- --full --source /path/to/pinned-opendb
npm run catalog:stats
```

Rehearse on local PostgreSQL with `--local --directory /path/to/disposable`. A successful normalized catalog import establishes stable product IDs. Compatibility still needs exact hardware evidence. The public benchmark pack ships independently. Importing Blender aggregates into PostgreSQL is optional and uses a pinned CC0 archive and administrative command. [Catalog source and license](../architecture/hardware-catalog.md#data-and-license) · [Blender import](../architecture/performance-ownership.md#sources-and-reproducible-import)

## Enable owner access first

1. In GitHub’s **Developer settings → OAuth Apps**, register the exact site origin and callback `https://rigpilot-ai.netlify.app/api/auth/callback/github`. Use a separate registration for any approved test origin.
2. With the intended GitHub user signed in, run `gh api user --jq .id` in a trusted terminal. Confirm the account and store the immutable numeric ID privately. Through the admin connection insert the one authorized row with `INSERT INTO authorized_owner (github_id) VALUES ('<numeric GitHub ID>');`. Do not replace an existing owner without planning ownership and recovery.
3. Generate `AUTH_SECRET` in a trusted terminal or password manager, for example using `openssl rand -hex 32`. Set the following through Netlify's production Functions environment. For environments that lack the applicable scope controls, keep previews disabled or credentials unset until isolation can be verified. Never commit, paste into a chat, or enter real credentials in an application form.

| Setting                                                           | Purpose                                                                                                   |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `AUTH_BASE_URL`                                                   | Exact HTTPS production origin.                                                                            |
| `AUTH_SECRET`                                                     | Random secret at least 32 characters.                                                                     |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                        | The production OAuth app values.                                                                          |
| `OWNER_GITHUB_ID`                                                 | The single authorized numeric GitHub ID.                                                                  |
| `PRIVATE_DATABASE_URL`                                            | Pooled PostgreSQL connection as the private runtime login.                                                |
| `CATALOG_BACKEND`, `DATABASE_URL`                                 | Optional. Use `postgres` and the read-only connection, or leave the bundled sample enabled without a URL. |
| `RETAILER_LIVE_ENABLED`                                           | Keep `false` until the remaining checks are complete.                                                     |
| `SERPAPI_API_KEY`                                                 | Optional. Dedicated verified Free key.                                                                    |
| `RETAILER_HOURLY_REQUEST_LIMIT`, `RETAILER_MONTHLY_REQUEST_LIMIT` | Persistent application caps, at most 20 and 200. Lower them if desired.                                   |
| `RETAILER_MAX_RESULTS`                                            | Bounded normalized results, default 16, maximum 24.                                                       |
| `RETAILER_RESULT_RETENTION`                                       | Keep `none` for transient offers.                                                                         |
| `AI_CLOUD_ENABLED`, `GEMINI_FREE_TIER_VERIFIED`                   | Leave false. Gemini remains policy-disabled.                                                              |
| `DATABASE_ADMIN_URL`                                              | Administrative shell only. Exclude it from all deployment contexts.                                       |

4. Verify the published revision and open Settings. Sign in with the intended account. Verify an unauthorized identity is rejected in an authorized environment. Sign out, revisit an open owner tab and check API session denial. Use Settings → **Check workspace readiness** to confirm application grants, canonical rows, benchmark pack, private records, and quota counters. Verify navigation with a phone before saving personal data.

## Authorize a live smoke search separately

Confirm the dedicated key’s plan and usage in the SerpApi account dashboard. Verify the persistent counters and kill switches first. Agree to one search for an exact canonical component selected in Deal Finder, with up to **two chargeable shopping requests**. A free Account API check also verifies the upstream plan and allowance before shopping. Explicitly approve the component search before enabling and running it. Then enable the deployment flag and the owner setting, read the counters, and execute through Deal Finder. Confirm links, exact part/condition, seller, retailer exclusion, shipping evidence and the counter delta. Leave unresolved shipping visible. Disable the owner switch again if onboarding is incomplete. Never infer a retailer actually supplied an offer from a fixture or a planned search.

## Free-tier controls

Published allowances checked December 30, 2026 UTC. Check the account dashboards for actual usage and legacy plan differences.

| Service      | Published controls                                                                                                                                                                                                                                                                                                                                                                      |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Netlify Free | Credit-based Free includes 300 credits per monthly billing cycle with a hard limit. Review deploy, compute, bandwidth and requests in Billing. Reaching the limit can pause the site until reset. Deploy previews use the provider’s applicable usage rules. [Netlify credit plans](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) |
| Neon Free    | 100 CU-hours and 5 GB public transfer per project/month, 1 GB storage/project with 20 GB across projects, up to 2 CU, five-minute autosuspend. Storage is a continuous cap. The Free plan’s restore history is limited. Enable account notices and monitor the project usage rather than estimating from app requests. [Neon Free limits](https://neon.com/docs/introduction/plans)     |
| SerpApi Free | 250 searches per month and 50/hour throughput. RigPilot caps are 200/month and 20/hour, with UTC local windows and separate upstream allowance checks. Read the actual reset and plan in the account dashboard. No scheduled searches. [SerpApi plans](https://serpapi.com/pricing)                                                                                                     |
| GitHub Free  | Standard GitHub-hosted runners have free use for public repositories. Check the billing page for private repository credits and storage limits if visibility changes. Keep elevated runners and paid overages disabled. [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)                                                            |
| AI           | Browser interpretation has no external usage. Ollama is optional and loopback-only in authenticated development. Gemini remains disabled. [AI policy](../architecture/ai-requirements.md)                                                                                                                                                                                               |

## Recovery and maintenance

Keep the application JSON export and a database backup separately. Owner exports include history, inventory, purchases, watches, private systems, benchmark measurements and energy scenarios. They exclude credentials, sessions, and provider offers. Scope larger records into connected batches within the import limits. Keep the backup encrypted at rest and out of Git, Netlify previews, and file-sharing links. Import preview validates the data, and confirmation appends new records in a transaction. The importer accepts older version 1 tracking archives. Existing record IDs are skipped. Rehearse first against a clean disposable database and verify linked records, amounts and counts.

For database recovery, use Neon’s available snapshot or point-in-time features within the account’s actual history. Keep an encrypted off-platform logical dump from the direct administrative connection. Use matching PostgreSQL client tools and a new disposable target. Store credentials in a protected service file or password prompt so they stay out of shell history and process arguments.

```sh
umask 077
pg_dump --format=custom --no-owner --no-acl --file rigpilot.pgcustom --dbname service=rigpilot-source
pg_restore --exit-on-error --single-transaction --no-owner --no-acl --dbname service=rigpilot-restore rigpilot.pgcustom
```

Audit the restored schema and reapply the approved role grants. Use a separate destination database or branch for failures, accidental deletions and recovery verification. Keep the old production target intact until the owner approves a cutover. If only the application deploy fails, roll back to a known compatible Netlify deploy and verify its revision. Never undo a newer schema on a live database to match an older application. For a failed migration, stop new writes, preserve diagnostics, and restore to a separate verified target before approval to cut over. [Neon pg_dump and pg_restore](https://neon.com/docs/import/migrate-from-postgres)

To stop retailer requests, turn off the owner switch and set `RETAILER_LIVE_ENABLED=false` in production when authorized. For an unauthorized account or credential incident, disable owner access and revoke sessions through an administrator. Rotate the affected GitHub OAuth secret, auth secret, database passwords or provider key in that service’s console, replace the scoped variables, and verify a fresh owner session. Revoke the previous credential. Keep provider retention set to none unless the terms and policy are reviewed.

Use Netlify deploy and Function logs and Neon query/activity metrics for troubleshooting. Search sanitized events for the support reference and category returned by the app. Investigate auth configuration or provider plan failures in their dashboards. During a database or provider outage, use the credential-free catalog, local brief and optimizer. Let live usage stop during an allowance or service outage. Preserve real price and compatibility uncertainty while reviewing a candidate.

## Ordered owner verification

1. Confirm Netlify Free, Neon Free and any existing SerpApi Free plan in the owner dashboards. Check each allowance, overage setting and preview environment. Keep previews credential-free and compare the production deploy with `/api/health`.
2. Rehearse schema migrations, role grants and backup restore on a disposable Neon branch. After approval, apply migrations through `0005_performance_ownership`, audit both restricted roles and import the pinned canonical catalog. Verify the dataset revision and import counts. Keep the administrative DSN in the trusted shell. Enable PostgreSQL public browsing only if the read-only catalog role has been verified.
3. Register the exact GitHub OAuth callback and one immutable owner row. Set the production Functions variables listed above. Leave retailer and cloud AI flags off. Sign in, check workspace readiness, save a synthetic build, sign out across tabs, sign back in and confirm the record persists. Remove the synthetic record through the normal owner workflow if desired. Verify a backup in a disposable restore target before entering real records.
4. Verify the dedicated SerpApi Free account and the hosted quota counters. Explicitly authorize one Deal Finder search for `AMD Ryzen 5 7600` (`opendb-6b03b443-7b22-491c-b301-7e2a285359df`) before enabling the deployment and owner switches. The ceiling is **two chargeable requests** (one Shopping search and at most one product lookup), plus the free Account API check. Use new condition, free home delivery and Micro Center exclusion. Check the exact model, retailer, seller, condition, stock, item price, shipping and quota delta. Leave shipping unknown when the result lacks evidence. Apply a legitimate offer to a synthetic build only after checking it. Disable the switches after testing if activation is still incomplete.
5. Approve the stable release and tag only after hosted authentication, persistence and retailer verification pass. Compare the published revision with GitHub again after any approved production deploy.
