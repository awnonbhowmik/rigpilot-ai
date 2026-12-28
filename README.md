# RigPilot AI

RigPilot AI is a personal PC planning workspace designed to run at zero recurring subscription cost. It helps organize budgets, planned components, retailer preferences, and compatibility evidence for gaming, development, Linux, AI/ML, office, NAS, and general-purpose systems.

Phase 1 includes a dashboard and nine additional pages. The dashboard shows sample budgets, builds, offers, compatibility statuses, and provider usage. The AI Builder previews a local requirements brief. The Manual Builder estimates parts and known shipping. Deal Finder filters demo offers through browser-local retailer preferences. Comparison and Compatibility show sample scenarios, and My Hardware, Price Watchlist and Purchase Tracker have empty states ready for persistence.

The app clearly labels its demonstration data. Phase 1 makes zero AI, retailer, or database calls. All prices and compatibility examples shown in the demo are illustrative.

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

| Variable                                                     | Phase 1 behavior                                                                   |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `RIGPILOT_MODE`                                              | Defaults to `demo`, the only accepted value.                                       |
| `AI_MONTHLY_REQUEST_LIMIT`, `RETAILER_MONTHLY_REQUEST_LIMIT` | Non-negative limits reserved for controlled provider integration. Default to zero. |
| `PROVIDER_CACHE_TTL_SECONDS`                                 | Reserved cache retention setting. Defaults to zero.                                |
| `DATABASE_URL`                                               | Optional PostgreSQL connection string. Leave unset.                                |
| `GEMINI_API_KEY`, `SERPAPI_API_KEY`                          | Reserved server-side credentials. Leave unset.                                     |
| `OLLAMA_BASE_URL`                                            | Reserved base URL for the optional local adapter. Leave unset.                     |

## Validation

| Command                                   | Purpose                                                              |
| ----------------------------------------- | -------------------------------------------------------------------- |
| `npm run build` / `npm run start`         | Build and serve the production application.                          |
| `npm run format` / `npm run format:check` | Format source or check it with Prettier.                             |
| `npm run lint` / `npm run typecheck`      | Run ESLint and strict TypeScript with generated Next.js route types. |
| `npm test` / `npm run test:coverage`      | Run unit and integration tests, optionally with coverage.            |
| `npm run test:e2e`                        | Run Playwright against a production build on port 3100.              |

For browser tests, first run `npx playwright install chromium` and `npm run build`. If Playwright’s browser download is unavailable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to the path of an installed compatible Chromium or Chrome browser.

## Git and CI

The target is a private GitHub repository named `rigpilot-ai`, with default branch `main` and remote `origin`. Use branches and pull requests for ongoing development. The CI workflow runs formatting, lint, types, unit and integration tests, and a production build on pushes and pull requests targeting `main`. CI uses npm caching and read-only repository permissions. Browser tests run on demand to conserve CI minutes.

## Deploy to Netlify Free

1. Sign in to a **Free** Netlify team. Choose **Add new project → Import a Git repository → GitHub**.
2. Grant the Netlify GitHub App access to the private `rigpilot-ai` repository and select `main` for production.
3. Use the repository root. The included `netlify.toml` sets Node 24, build command `npm run build`, and publish directory `.next`. Netlify automatically selects the Next.js adapter for App Router and Route Handlers.
4. Leave credentials and provider limits unset. If setting the mode explicitly, use `RIGPILOT_MODE=demo` in the Netlify project environment. Deploy previews should use the same settings.
5. Request `rigpilot-ai` as the site name if available. Use the assigned free `.netlify.app` address, then verify the dashboard and `/api/health` on that address.

Free usage limits and pricing can change. Stay on the Free plan and wait for credits to reset if Netlify pauses the project. Builds, requests and bandwidth count toward applicable usage limits. Defer deploy previews or automatic deployments when they would exhaust the budget. [Netlify deployment guide](https://docs.netlify.com/start/quickstarts/deploy-from-repository/) · [Netlify billing and pause behavior](https://docs.netlify.com/manage/billing/resume-paused-projects/)

## Security and third-party data

The public demo contains fictional or illustrative data only. An access-controlled source repository provides source privacy. Protect the deployed app separately before enabling private data or provider requests. The public health route reports just app status and mode. See [SECURITY.md](SECURITY.md) and [owner authentication and quota design](docs/decisions/0003-security-and-cost.md).

Phase 1 bundles no catalog export or retailer feed. Before importing or storing third-party data, record license and attribution requirements, verify allowed use and retention, and track provenance per record. See the [provider and licensing evaluation](docs/decisions/0002-data-and-providers.md).

The [roadmap](docs/roadmap.md) covers nine phases from catalog ingestion through secure deployment of persistent features. The next development milestone is the licensed hardware catalog and initial PostgreSQL migrations.
