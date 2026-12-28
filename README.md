# RigPilot AI

RigPilot AI is a personal PC planning workspace designed to run at zero recurring subscription cost. It helps organize budgets, planned components, retailer preferences, and compatibility evidence for gaming, development, Linux, AI/ML, office, NAS, and general-purpose systems.

RigPilot includes a [Hardware Catalog](docs/architecture/hardware-catalog.md) with 24 attributed real parts, separate fictional fixtures, and an optional Neon-backed catalog. Search and filter parts, inspect their technical specifications and source, and assemble a browser-local Manual Builder draft. Preliminary compatibility checks cover CPU socket, memory generation, motherboard form factor and GPU length. Retailer prices, tax and shipping remain unavailable for real parts.

The dashboard, AI Builder and Deal Finder still use labeled demonstrations. The default app uses no cloud credentials or external API calls.

## Stack and architecture

Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn-compatible components, Lucide, and Recharts power the interface. Zod validates domain inputs. Drizzle and the Neon serverless client define the PostgreSQL foundation. Vitest, React Testing Library, and Playwright cover validation. GitHub Actions runs CI and Netlify provides deployment.

Business rules, provider contracts, validation, UI and database definitions have separate modules inside one Next.js application. See the [architecture overview](docs/architecture/overview.md) and the [decision records](docs/decisions/).

## Local development

Install Node.js 24 LTS (24.15 or later in the 24.x line) and npm 11 or later. If you use nvm, run `nvm install` followed by `nvm use`.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Environment setup is optional. Copy `.env.example` to `.env.local` only when you need to customize a setting. `GET /api/health` reports public app health and demo status.

| Variable                                                     | Behavior                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| `RIGPILOT_MODE`                                              | Defaults to `demo`, the only accepted value.                                          |
| `AI_MONTHLY_REQUEST_LIMIT`, `RETAILER_MONTHLY_REQUEST_LIMIT` | Non-negative limits reserved for controlled provider integration. Default to zero.    |
| `PROVIDER_CACHE_TTL_SECONDS`                                 | Reserved cache retention setting. Defaults to zero.                                   |
| `CATALOG_BACKEND`                                            | `sample` (default), `demo`, or opt-in `postgres`.                                     |
| `DATABASE_URL`                                               | Optional Neon connection for the read-only catalog role.                              |
| `DATABASE_ADMIN_URL`                                         | Administrative connection for migration and import commands. Keep out of deployments. |
| `GEMINI_API_KEY`, `SERPAPI_API_KEY`                          | Reserved server-side credentials. Leave unset.                                        |
| `OLLAMA_BASE_URL`                                            | Reserved base URL for the optional local adapter. Leave unset.                        |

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

With the reviewed source checkout, use `npm run catalog:dry-run` to validate it. Run `npm run db:local` to migrate embedded PostgreSQL, then `npm run catalog:import -- --local` and `npm run catalog:stats -- --local`. For Neon, select a Free project and use a separate owner connection for `npm run db:migrate` and `npm run catalog:import`. Full source, migration, recovery and reader-role instructions are in the [catalog operations guide](docs/architecture/hardware-catalog.md).

## Git and CI

The GitHub repository is `awnonbhowmik/rigpilot-ai`, with default branch `main` and remote `origin`. Use branches and pull requests for ongoing development. The CI workflow runs formatting, lint, types, unit and integration tests, and a production build on pushes and pull requests targeting `main`. CI uses npm caching and read-only repository permissions. Browser tests run on demand to conserve CI minutes.

## Deploy to Netlify Free

1. Sign in to a **Free** Netlify team. Choose **Add new project → Import a Git repository → GitHub**.
2. Grant the Netlify GitHub App access to the `rigpilot-ai` repository and select `main` for production.
3. Use the repository root. The included `netlify.toml` sets Node 24, build command `npm run build`, and publish directory `.next`. Netlify automatically selects the Next.js adapter for App Router and Route Handlers.
4. Leave credentials and provider limits unset for the bundled sample or demo. For an opted-in Neon catalog, follow the [read-only production setup](docs/architecture/hardware-catalog.md#neon-and-netlify-free-setup). Keep previews credential-free.
5. Request `rigpilot-ai` as the site name if available. Use the assigned free `.netlify.app` address, then verify the dashboard and `/api/health` on that address.

Free usage limits and pricing can change. Stay on the Free plan and wait for credits to reset if Netlify pauses the project. Builds, requests and bandwidth count toward applicable usage limits. Defer deploy previews or automatic deployments when they would exhaust the budget. [Netlify deployment guide](https://docs.netlify.com/start/quickstarts/deploy-from-repository/) · [Netlify billing and pause behavior](https://docs.netlify.com/manage/billing/resume-paused-projects/)

## Security and third-party data

The public app serves the attributed noncommercial hardware sample and labeled demo records. Keep saved drafts in the browser until single-owner authorization is implemented. The public health route reports app status and demo mode without querying the catalog database. See [SECURITY.md](SECURITY.md) and the [owner authentication and quota design](docs/decisions/0003-security-and-cost.md).

BuildCores OpenDB is pinned and its normalized sample is distributed separately under CC BY-NC-SA 4.0. See the [license and attribution details](docs/architecture/hardware-catalog.md#data-and-license) and the [catalog decision record](docs/decisions/0004-hardware-catalog.md).

The [roadmap](docs/roadmap.md) covers the next milestone on retailer prices, offer provenance, and access controls.
