# Phase 14 verification

Phase 14 starts at `6197d28f7d4db71114c2c22130efd52d1d7d93a2`, the merge of the repository consolidation. The starting GitHub CI run passed. The feature branch is `feature/visual-catalog-and-pwa`. [Baseline CI](https://github.com/awnonbhowmik/rigpilot-ai/actions/runs/52654160286)

## Hardware visuals

| Coverage                                                    |                   Merged baseline |   Phase 14 |
| ----------------------------------------------------------- | --------------------------------: | ---------: |
| Primary catalog records                                     |                               634 |        634 |
| Grouped primary listings                                    |                               634 |        551 |
| Accessories                                                 |                                10 |         10 |
| Exact-model photos                                          |                                 8 |         16 |
| Primary variants with reference photos                      |                                 0 |        618 |
| Accessory listings with reference photos                    |                                 0 |         10 |
| Primary variants and accessories with a recognizable figure | Exact photos and category symbols | 644 of 644 |

The phase carries forward the local grouping and reference photos, adds seven newly verified exact photos, and adds 32 original SVG figures. The eight approved baseline photos remain credited. The seven new additions include six CPU packages and a Samsung 990 PRO 4 TB drive. Photo files and figure assets total about 2.9 MiB across the whole catalog. Product images load lazily at compact or detail size.

The common renderer handles photo errors and covers demo data, custom hardware, imported catalog entries, owner records, purchase rows, watched parts, and build comparisons. Its illustration selection uses documented form factors and hardware types. Representative photos remain labeled even in variant lists. The exact-photo count is below the 50–100 target. Additional exact photos require a source with matching model evidence and verifiable reuse rights. [Image licensing and audit](data-and-licensing.md#visual-coverage-and-imports)

The consolidation cleanup removes the superseded category-symbol fallback from hardware rows. The image audit checks original visual files, thumbnail dimensions, catalog identities, and complete bundled coverage. The catalog snapshots and migrations remain byte-for-byte intact.

## PWA and offline workflow

- Tested the standalone manifest, local PNG icons, maskable icon, service-worker installation, and public-only cache contents.
- With networking disabled, Chromium opened the public offline shell, browsed downloaded data, edited a browser-local draft, interpreted a brief, checked compatibility, and generated bounded options without retailer prices.
- The worker caches the standalone shell, public data, and shared visual assets. It never stores authenticated documents, private APIs, retailer responses, or owner records. [Offline cache design and supported routes](../architecture/offline-planning.md)

## Screens and local measurements

The captures compare the catalog, component picker, Manual Builder, optimizer, Shopping Plan, and dashboard at desktop and mobile sizes. The tablet capture shows the updated component table. The offline capture was taken with networking disabled. [Desktop comparison](../archive/phase-14/desktop-comparison.webp) · [Mobile comparison](../archive/phase-14/mobile-comparison.webp) · [Tablet picker](../archive/phase-14/picker-tablet.webp) · [Offline planner](../archive/phase-14/offline-mobile.webp)

Local webpack measurements use three cold Chromium contexts per route. Transfer sizes are encoded response bytes. Timings are the median navigation load event, so these figures describe local runs.

| Route            | JS before / after (KiB) | CSS before / after (KiB) | Load before / after (ms) |
| ---------------- | ----------------------: | -----------------------: | -----------------------: |
| Hardware Catalog |           258.3 / 264.1 |              11.7 / 12.1 |                224 / 255 |
| Component picker |           258.3 / 264.1 |              11.7 / 12.1 |                223 / 241 |
| Manual Builder   |           270.9 / 275.1 |              11.7 / 12.1 |                214 / 215 |
| Build Optimizer  |           285.8 / 291.9 |              11.7 / 12.1 |                188 / 196 |
| Shopping Plan    |           270.6 / 274.8 |              11.7 / 12.1 |                189 / 187 |
| Dashboard        |           351.7 / 359.6 |              11.7 / 12.1 |                217 / 219 |

## Verification and release

Formatting, ESLint, strict TypeScript, the image and evidence audits, and webpack and Turbopack production builds passed. The local suite passed 155 unit and integration tests and 33 public browser tests. The public suite covers axe accessibility, variants, image fallback, the Ubuntu workstation brief and the no-network PWA flow. Three separate authenticated browser scenarios passed with disposable PostgreSQL 18.7, including the protected workstation, private benchmark comparisons, and cross-tab session revocation.

The branch is intended for a credential-free deployment preview. Production activation, private hosted sign-in, and any live provider calls require the separate existing release gates. [Production readiness](../production/readiness.md)
