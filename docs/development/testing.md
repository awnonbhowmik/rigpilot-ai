# Testing

Run these commands from the repository root.

| Command                           | Scope                                                                                                                         |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm run format:check`            | Prettier over source and documentation.                                                                                       |
| `npm run lint`                    | ESLint and React Hooks rules.                                                                                                 |
| `npm run typecheck`               | Next.js route generation and strict TypeScript.                                                                               |
| `npm test`                        | Unit and integration suites, including PGlite migrations, grants, owner isolation and quotas.                                 |
| `npm run build`                   | Production Next.js build.                                                                                                     |
| `npm run test:e2e -- --workers=2` | Public Playwright suite, including keyboard navigation, responsive layouts and both themes.                                   |
| `npm run test:owner`              | Owner browser scenarios using a dedicated disposable PostgreSQL cluster and synthetic OAuth sessions.                         |
| `npm run audit:images`            | Check image classifications, bundled model coverage, and unique local files. Pass `-- --missing` to list uncovered model IDs. |
| `npm run audit:evidence`          | Inventory versioned compatibility and benchmark evidence by coverage.                                                         |

Install Chromium with `npx playwright install chromium` or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an installed compatible browser. Build before starting the public browser tests. The public runner uses port 3100 and skips three owner scenarios. The owner runner requires PostgreSQL binaries, uses loopback ports 3103 and 55483, and accepts an alternate directory with `npm run test:owner -- /path/to/postgresql/bin`.

Use `npm run bench:compatibility`, `npm run bench:optimizer` and `npm run bench:requirements` for local timing samples. Run `npx playwright test tests/e2e/offline-planner.spec.ts` against a production build to verify registration, offline drafts and public cache boundaries. Check the repository contribution notes and version-matched Next.js documentation before updating the toolchain.
