# Repository structure

`src/app` contains Next.js routes and route-level integration. Shared primitives and the application shell live in `src/components/ui` and `src/components/layout`. Feature presentation, client state and feature-specific domain modules live in `src/features`. Client modules import deterministic domain rules from feature `model` directories. Keep provider access and server persistence outside client components.

`src/lib` contains shared AI, auth, database, hardware, retailer, security and validation code. Database tables are grouped by domain and exported from `src/lib/database/schema.ts`, the stable Drizzle entry point. The `drizzle` directory contains historical migrations. Schemas and their derived types live in `src/schemas` and `src/types`, while `src/config` holds defaults and clearly labeled demo records.

`src/styles/globals.css` imports theme, base, layout, shared controls and feature styles in cascade order. Keep responsive rules with their domains and preserve the order when adding styles. `public` serves reviewed public snapshots, hardware photos, and the application icon.

Use `scripts/catalog` for catalog ingestion, `scripts/benchmarks` for benchmark ingestion and measurements, `scripts/database` for administration, `scripts/assets` for image metadata, `scripts/audits` for coverage reports, and `scripts/testing` for local browser test infrastructure. Shared synthetic fixtures and test helpers live under `tests`. See the [architecture index](../architecture/README.md) and [archived verification materials](../archive/README.md).
