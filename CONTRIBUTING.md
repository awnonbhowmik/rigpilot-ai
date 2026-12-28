# Contributing

1. Use Node 24 LTS and npm 11. Install from the lockfile with `npm ci`.
2. Branch from `main` and keep changes scoped to the current roadmap milestone.
3. Prefer fixtures in automated tests. Include source and retrieval metadata when adding external data.
4. Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Run `npm run test:e2e` for changes to web flows.
5. Open a pull request with verification details and document any schema, licensing, or deployment implications.

Use a private channel for security reports. See [SECURITY.md](SECURITY.md).
