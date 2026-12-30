# Phase 15 verification

Phase 15 starts from `40aefdfbecaa4503c927b1ece6c2718aedc4c924`, the PR #18 merge on `main`. The implementation was merged in PR #19 at `e564fb8fb27c90be742570b8459b6ddce08ef2fa`. For the production observation and owner-controlled steps, see the [1.0 release checklist](../production/readiness.md).

## Image coverage and fixes

The review checked the prior licensed source pages and the local photos against the catalog models. The 18 restored photos retain their licenses and attribution. The release selects 18 photos, zero authorized manufacturer renders, 623 model-specific 3D illustrations and three AI illustrations. That covers all 551 grouped listings, 634 exact component variants and ten accessories. Thirty-two original SVGs cover missing loads, demo and other parts outside the bundled image set. The exact photos use display copies up to 540 px. Eighteen shadowed 3D files and their thumbnails were removed. Legacy URLs for those models resolve to their restored photos.

Production returned static PWA files without the intended CSP. Netlify's static asset rules now match the local Next.js rules. The offline cache version includes image contents so replacing an asset at the same URL replaces the cache on update. AI Builder now presents the strict example budget as “Under $800.00.” Sorting controls wait until the picker is interactive, preventing a mobile selection from being lost during startup. CI runs the public browser suite and audits both image coverage and hardware evidence.

## Ubuntu workstation acceptance

The public brief and the disposable authenticated workflow cover Ubuntu for software development and occasional CUDA, four monitors plus the Wacom One 14, a strict ceiling below $800, preferred 64 GB RAM, Micro-ATX, new parts, free home delivery, energy efficiency and Micro Center exclusion. The owner fixture exercises an existing SSD allocation, saved configuration, alternatives, synthetic manual prices, a purchase and delivery intake, protection of purchased lines, and cross-session persistence. Synthetic amounts are test inputs.

The five-display topology remains unresolved without evidence for the selected motherboard, CPU graphics, GPU, firmware, Ubuntu drivers, ports and adapters. The build stays provisionally priced while any required checkout price, tax, shipping or availability is unknown. The evidence audit reports 92 compatibility records, 31 benchmark aggregates, and 437 catalog parts marked incomplete.

## Validation and page measurements

- Node 24 and npm 11 passed Prettier, ESLint, strict TypeScript, 155 unit and integration tests, both data audits, and the production Turbopack build.
- Chromium passed 34 public scenarios, including automated accessibility checks. The three signed-in scenarios passed with disposable PostgreSQL and synthetic sessions. The Vitest runner uses two concurrent workers to limit contention between embedded PostgreSQL fixtures. The existing test deadlines and assertions still apply.
- A native PostgreSQL 18.7 dump and restore recovered all six migration journal entries and one synthetic owner record into a separate database. The restored journal and both restricted-role audits passed.
- The offline test verified cache isolation and planning with the network disabled. A separate local Chromium run applied a waiting worker update, retired the previous public cache and reopened the saved anonymous draft offline.
- The committed npm lockfile advisory audit returned zero findings. No live provider requests were made.

The audited hardware assets, including the shared SVGs, grew from 3,954,360 to 4,326,424 bytes. Hosted acceptance requires separate owner verification.

Five fresh 1280 × 900 Chromium contexts per route ran against each local production build with service workers blocked. The table reports median encoded hardware image bytes and browser load time. These samples do not measure Netlify latency.

| Route                       | Image KiB before → after | Load ms before → after |
| --------------------------- | -----------------------: | ---------------------: |
| Processor catalog           |             61.6 → 162.2 |              259 → 261 |
| Graphics card catalog       |              76.3 → 76.3 |              223 → 244 |
| Ryzen 5 7600 specifications |               5.7 → 37.9 |              175 → 178 |
