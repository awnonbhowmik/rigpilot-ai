# Phase 13.5 repository consolidation

Baseline revision `584a3e3b87e82c38bc91f525b8168af52af69a35` was the merge of Phase 13 into `main`. The GitHub CI run for that commit passed. The [public health endpoint](https://rigpilot-ai.netlify.app/api/health) reported the same revision in demonstration mode. The refactor uses `refactor/repository-consolidation`, based on a clean worktree. Local variant and photo work on the earlier branch was preserved separately.

## Changes and audit findings

| Area                    | Finding                                                                                                      | Resolution                                                                                                                                                                                                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source organization     | Feature screens and feature-specific rules were spread across shared component and library folders.          | Route integration stays in App Router. Feature UI and models now live together, while shared UI, auth, provider boundaries and database code have dedicated homes. See the [repository structure](../../development/repository-structure.md).                                                                                                   |
| Compatibility           | The legacy four-rule adapter had two test callers and no application, script or route callers.               | Removed it and kept both regressions on the active engine, including fixture and reviewed GPU evidence.                                                                                                                                                                                                                                         |
| Pricing                 | The optimizer and checked order planner separately summed cents while propagating unknown prices.            | Both use the same nullable-cent sum. A regression compares the same reviewed per-unit inputs in Manual Builder, the optimizer and Shopping Plan. Actual ledger spending, offer assessment, and order-level budgets keep their separate contracts.                                                                                               |
| Styling                 | One stylesheet combined the theme, shell and all feature styles.                                             | Ordered imports preserve rule order. Styles are grouped by domain and the performance chart uses the existing blue token.                                                                                                                                                                                                                       |
| Database                | A single file declared all 36 tables and one private store combined reads with mutations.                    | Table declarations are grouped by domain behind the existing Drizzle export. Private reads and archive export live together, while transactions and owner checks stay in the mutation store. Drizzle generated no migration against a disposable copy of the existing snapshot.                                                                 |
| Data                    | Three public snapshots overlap and serve different runtime paths.                                            | The [data guide](../../development/data-and-licensing.md) distinguishes the 634-part discovery catalog, the 131-part optimizer seed and the 24-part recovery sample. The pinned manifest and selections moved to `data/catalog`. The snapshots, canonical IDs, licenses, evidence, and public benchmark aggregates remain byte-for-byte intact. |
| Visual assets           | Reviewed photos were stored in the snapshot directory.                                                       | Moved eight exact photographs and their thumbnails to `public/hardware-images`, retained their license records and legacy URLs, and added a shared resolver for photos and existing illustrations. The existing app icon moved to `public/icons`.                                                                                               |
| Validation and security | Schema compatibility and the owner, provider and quota paths have different trust boundaries.                | Kept the domain validators and authorization layers. Both generations of image paths remain valid for saved records. Disposable database and browser scenarios cover owner access, grants and accounting.                                                                                                                                       |
| Tests and scripts       | Several disposable PostgreSQL tests repeated setup, and administrative entry points mixed distinct purposes. | Shared the embedded database setup and a checked quote fixture. Grouped scripts by purpose and reused the same owner browser command locally and in CI. See the [testing guide](../../development/testing.md).                                                                                                                                  |
| Dependencies            | Two runtime packages have no source imports and are required peers.                                          | `react-dom` is a Next.js peer and `react-is` is a Recharts peer. Retained both and the lockfile. The lockfile audit reported zero advisories at verification.                                                                                                                                                                                   |
| Documentation           | Setup notes, active architecture and historical screenshots had overlapping entry points.                    | The README links to distinct setup, structure, testing, data and production guides. Historical screenshots are archived by phase, and decision records retain their original locations.                                                                                                                                                         |

The source import scan covered 229 baseline and 239 final TypeScript modules. It followed local static runtime imports and literal dynamic imports. It found no runtime import cycles or direct client imports of a `.server.ts` module or the owner tracking store. Route conventions, the worker entry point, test fixtures, public assets and administrative workflows were reviewed separately.

## Module sizes

| Module                      | Before |                                                         After |
| --------------------------- | -----: | ------------------------------------------------------------: |
| Global stylesheet           |  2,757 |                  16-line entry point and 15 ordered CSS files |
| Optimizer workspace         |  1,276 | 1,168, with worker lifecycle and purchasing context extracted |
| Tracking store              |  1,025 |                              855, plus a 198-line read module |
| Database schema entry point |    814 |                      6, plus six domain files of 47–247 lines |
| Requirements form           |    775 |                609, plus a separate request and provider form |
| Shopping workspace          |    774 |      566, plus purchase target and price observation controls |
| Optimizer costing           |    542 |                  541, with a shared nullable-cent calculation |
| Domain schemas              |    362 |             366, with support for both image path generations |

The largest remaining modules are the optimizer workspace, owner transaction dispatcher, ownership calculator and watchlist. Extract additional presentation or command responsibilities when their contracts change or measured bundle costs justify it. The tracking and purchasing transactions are higher risk than the layout refactors and merit dedicated review if changed.

## Verification

Formatting, ESLint, strict TypeScript and both webpack and Turbopack production builds passed. The automated suite passed 151 unit and integration tests and 30 public Playwright tests. The public runs covered the Ubuntu workstation brief, mobile selection, Shopping Plan, reflow, and keyboard and contrast checks in both themes. The disposable database migrations and role-grant checks passed. The image audit verified eight exact photos and their thumbnails. The evidence audit found 92 compatibility records across 45 subjects and 31 benchmark aggregates.

All three authenticated Playwright smoke tests passed against disposable PostgreSQL 18.7 using synthetic sessions. They verified existing-system analysis, the owner Ubuntu workstation from planning through purchase and resume, and revocation across browser tabs.

The six checked routes had pixel-identical baseline and refactor screenshots at 1360×900 and 390×844. The comparisons show each pair side by side. [Desktop captures](desktop-comparison.webp) · [Mobile captures](mobile-comparison.webp)

The following numbers are medians from three fresh Chromium contexts per route against the local webpack production build. JS and CSS are the encoded bytes reported by Resource Timing. Load time is the Navigation Timing load event in milliseconds. This is a local smoke measurement and does not predict hosted latency.

| Route            | JS before / after (KiB) | CSS before / after (KiB) | Load before / after (ms) |
| ---------------- | ----------------------: | -----------------------: | -----------------------: |
| Hardware Catalog |           258.7 / 258.3 |              11.7 / 11.7 |                284 / 224 |
| Component picker |           258.7 / 258.3 |              11.7 / 11.7 |                258 / 223 |
| Manual Builder   |           271.2 / 270.9 |              11.7 / 11.7 |                245 / 214 |
| Build Optimizer  |           285.9 / 285.8 |              11.7 / 11.7 |                242 / 188 |
| Shopping Plan    |           270.9 / 270.6 |              11.7 / 11.7 |                208 / 189 |
| Dashboard        |           351.2 / 351.7 |              11.7 / 11.7 |                229 / 217 |

## Branches and next phase

Fifteen existing remote feature and fix branches are ancestors of the baseline `main`, including `feature/smart-shopping`, `feature/streamlined-builder-and-purchasing`, and the Phase 9 and Phase 11 smoke-test fixes. These are candidates for owner review. No branch, tag, migration or release history was removed or rewritten.

Phase 14 can begin after the consolidation pull request merges. Its photography, illustrations, installability and offline cache are separate changes. The visual audit currently reports eight exact-model photos for the 634 primary products. Provider activation and production changes follow the [release gates](../../production/readiness.md).
