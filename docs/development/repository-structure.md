# Repository structure

`src/app` contains Next.js routes and route-level integration. Shared primitives and the application shell live in `src/components/ui` and `src/components/layout`. Feature presentation, client state and feature-specific domain modules live in `src/features`. Client modules import deterministic domain rules from feature `model` directories. Keep provider access and server persistence outside client components.

`src/lib` contains shared AI, auth, database, hardware, retailer, security and validation code. Database tables are grouped by domain and exported from `src/lib/database/schema.ts`, the stable Drizzle entry point. The `drizzle` directory contains historical migrations. Schemas and their derived types live in `src/schemas` and `src/types`, while `src/config` holds defaults and clearly labeled demo records.

`src/styles/foundation` contains theme tokens, base rules, layout, shared controls, and accessibility defaults. `src/styles/features` contains domain-specific styles. `src/styles/globals.css` imports both groups in cascade order. Keep responsive rules with their domains and preserve the import order when moving styles.

`public/catalog-data` and `public/benchmark-data` hold reviewed snapshots. `public/icons` and `public/images` hold application artwork. Hardware visuals live in `public/hardware-images/exact` for reviewed photos and manufacturer renders, `ai` for generated illustrations, `renders/<kind>` for 3D illustrations, and `figures` for representative SVGs. The manifests in `data/hardware/visuals` record model IDs and provenance. `src/lib/hardware/visuals` resolves canonical paths and maps older public URLs to those files.

Use `scripts/catalog` for catalog ingestion, `scripts/benchmarks` for benchmark ingestion and measurements, `scripts/database` for administration, `scripts/assets/hardware` for preparing hardware artwork, `scripts/audits` for coverage reports, and `scripts/testing` for local browser test infrastructure. Shared synthetic fixtures and test helpers live under `tests`. See the [architecture index](../architecture/README.md) and [archived verification materials](../archive/README.md).
