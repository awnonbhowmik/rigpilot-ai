# RigPilot AI

RigPilot AI is a personal PC planning workspace designed to run at zero recurring subscription cost. It helps organize budgets, planned components, retailer preferences, and compatibility evidence for gaming, development, Linux, AI/ML, office, NAS, and general-purpose systems.

RigPilot includes a [Hardware Catalog](docs/architecture/hardware-catalog.md) with 634 attributed real parts across eight categories, separate fictional fixtures, and an optional Neon-backed catalog. Search by model or part number, filter specifications, compare variants, and assemble a browser-local Manual Builder draft. The [Compatibility Checker](docs/architecture/hardware-compatibility.md) evaluates quantities, BIOS, memory, storage, expansion, power, fit, cooling, OS/CUDA and displays against versioned evidence. Manual Builder shows findings and replacement choices, and the catalog can filter the current page against the draft. An optional owner-only workspace searches approved retailers and lets the owner apply an offer or enter a price manually. Shipping, seller and price evidence retain their original uncertainty.

Public visitors see the demonstration dashboard. The signed-in owner sees saved builds, buying progress, inventory, watches, and quota status. The [AI Builder](docs/architecture/ai-requirements.md) interprets build requests in the browser, then lets users edit and confirm compatibility requirements. The default deployment and public Deal Finder remain credential-free. See [owner and retailer setup](docs/architecture/retailer-search.md) for the optional live workspace.

Optional Ollama inference uses a signed-in, loopback development session. Gemini is disabled for this personal application under the current provider terms. See the [configuration and privacy guide](docs/architecture/ai-requirements.md) for local setup and the cloud policy.

The [Build Optimizer](docs/architecture/build-optimization.md) generates bounded configurations from a confirmed brief. It starts with a 131-part baseline and expands it with a bounded, workload-aware shortlist on demand. Compare up to three results and apply a reviewed configuration to Manual Builder. Existing owner controls govern optional live quote discovery.

The [private tracking workspace](docs/architecture/private-tracking.md) connects saved build revisions, inventory allocations, purchase accounting, price history and opt-in alerts. Manual Builder, Build Optimizer, and exact catalog products can feed the workspace. Production needs the owner database migration and runtime grants.

The [Benchmark Explorer, Upgrade Advisor and ownership calculator](docs/architecture/performance-ownership.md) use versioned rendering evidence and disclosed energy inputs. The signed-in owner can save existing systems, record local measurements, and compare proposed changes without publishing personal data.

## Stack and architecture

Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn-compatible components, Lucide, and Recharts power the interface. Zod validates domain inputs. Drizzle and the Neon serverless client define the PostgreSQL foundation. Vitest, React Testing Library, and Playwright cover validation. GitHub Actions runs CI and Netlify provides deployment.

Business rules, provider contracts, validation, UI and database definitions have separate modules inside one Next.js application. See the [architecture overview](docs/architecture/overview.md) and the [decision records](docs/decisions/).

## Local development

Install Node.js 24 LTS (24.15 or later in the 24.x line) and npm 11 or later. If you use nvm, run `nvm install` followed by `nvm use`.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Environment setup is optional. Copy `.env.example` to `.env.local` only when you need to customize a setting. `GET /api/health` reports public app health, mode, version, and known deployment revision.

| Variable                                                                                  | Behavior                                                                                         |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Setting                                                                                   | Purpose                                                                                          |
| ---                                                                                       | ---                                                                                              |
| `CATALOG_BACKEND`, `DATABASE_URL`                                                         | Public catalog source. The default uses the credential-free 634-part catalog.                    |
| `DATABASE_ADMIN_URL`                                                                      | Administrative migrations and catalog imports. Keep out of Netlify.                              |
| `AUTH_BASE_URL`, `AUTH_SECRET`, `OWNER_GITHUB_ID`                                         | Owner OAuth origin, private auth secret, and immutable GitHub account ID.                        |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                                                | Dedicated GitHub OAuth App credentials.                                                          |
| `PRIVATE_DATABASE_URL`                                                                    | Pooled Neon connection for the restricted owner runtime role.                                    |
| `SERPAPI_API_KEY`, `RETAILER_LIVE_ENABLED`                                                | Dedicated Free key and explicit deployment switch, which defaults off.                           |
| `RETAILER_HOURLY_REQUEST_LIMIT`, `RETAILER_MONTHLY_REQUEST_LIMIT`, `RETAILER_MAX_RESULTS` | Local caps default to 20 per hour, 200 per UTC month, and 16 rows.                               |
| `RETAILER_RESULT_RETENTION`                                                               | `none` by default. `normalized` optionally permits short private retention after a terms review. |

## Validation

| Command                                   | Purpose                                                              |
| ----------------------------------------- | -------------------------------------------------------------------- |
| `npm run build` / `npm run start`         | Build and serve the production application.                          |
| `npm run format` / `npm run format:check` | Format source or check it with Prettier.                             |
| `npm run lint` / `npm run typecheck`      | Run ESLint and strict TypeScript with generated Next.js route types. |
| `npm test` / `npm run test:coverage`      | Run unit and integration tests, optionally with coverage.            |
| `npm run test:e2e`                        | Run Playwright against a production build on port 3100.              |

For browser tests, first run `npx playwright install chromium` and `npm run build`. If Playwright’s browser download is unavailable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to the path of an installed compatible Chromium or Chrome browser.

## Catalog migration and import

With the reviewed source checkout, use `npm run catalog:dry-run` to validate it. Run `npm run db:local` to migrate embedded PostgreSQL, then `npm run catalog:import -- --local` and `npm run catalog:stats -- --local`. For Neon, select a Free project and use a separate owner connection for `npm run db:migrate` and `npm run catalog:import`. For a measured full administrative import and its storage cost, see the [Phase 6 catalog guide](docs/architecture/phase-6-catalog-readiness.md). Full source, migration, recovery and reader-role instructions are in the [catalog operations guide](docs/architecture/hardware-catalog.md).

The [Shopping Plan](docs/architecture/smart-shopping.md) connects the active draft and saved builds with acquisition progress, checked seller groups, purchase targets and alternative review. Photo attribution and the coverage audit are included.

The [Phase 12 builder and purchasing guide](docs/architecture/streamlined-builder.md) covers table pickers, exact replacements, and verified-input bundle and cart comparisons.

See the [Phase 11 evidence and readiness report](docs/architecture/hardware-intelligence.md) for exact hardware evidence, reviewed accessories, and the activation checklist. The [Phase 10 verification report](docs/architecture/catalog-modernization.md) remains available for navigation, benchmark and pricing rules, screenshots, and measured performance.

## Git and CI

The GitHub repository is `awnonbhowmik/rigpilot-ai`, with default branch `main` and remote `origin`. Use branches and pull requests for ongoing development. The CI workflow runs formatting, lint, types, unit and integration tests, and a production build on pushes and pull requests targeting `main`. CI uses npm caching and read-only repository permissions. CI runs selected public browser tests. The full public suite and the disposable authenticated suite can also run on demand.

## Production setup and release readiness

Use the [production deployment and recovery guide](docs/production/deployment.md) for Netlify, Neon, role grants, GitHub OAuth and approved retailer activation. The app remains credential-free by default. Review the [release readiness checklist](docs/production/readiness.md) before activating hosted features or tagging version 1.0.

## Security and third-party data

The public app serves the attributed noncommercial hardware sample and labeled demo records. Draft component choices stay in the browser. Owner authentication, provider usage, and manual offers use a separately authorized database role. The public health route reports app status and demo mode without querying the catalog database. See [SECURITY.md](SECURITY.md) and the [owner authentication and quota design](docs/decisions/0003-security-and-cost.md).

BuildCores OpenDB is pinned and its normalized sample is distributed separately under CC BY-NC-SA 4.0. See the [license and attribution details](docs/architecture/hardware-catalog.md#data-and-license) and the [catalog decision record](docs/decisions/0004-hardware-catalog.md).

The [roadmap](docs/roadmap.md) tracks the builder, purchasing and hosted activation milestones.
