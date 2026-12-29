# Phase 10 hardware discovery

## Sources and identity

The credential-free catalog grew from 24 browseable products to 632. The former optimizer pool exposed 131 real parts as a separate view. All IDs from both sets remain in the revised catalog. The optional full administrative import contains 26,377 accepted records from the same revision.

| Category       | Earlier default | Unified catalog |
| -------------- | --------------: | --------------: |
| Processors     |               3 |              78 |
| Graphics cards |               3 |             108 |
| Motherboards   |               3 |              88 |
| Memory         |               3 |              82 |
| Storage        |               3 |              72 |
| Power supplies |               3 |              72 |
| Cases          |               3 |              68 |
| CPU coolers    |               3 |              64 |
| Total          |              24 |             632 |

Each canonical identifier is `opendb-<upstream UUID>`. The normalizer retains published part numbers and source provenance. Hardware families group related products for discovery. Compatibility, offers, bookmarks and benchmarks use the exact variant. Desktop and mobile designations are based on explicit model or specification evidence. An unresolved platform stays unknown.

BuildCores OpenDB revision `7ce5f4628daed5f9c3cc0c6c8ea6fe63a0b5b012` is distributed as normalized, attributed noncommercial data under CC BY-NC-SA 4.0. The pinned dry run accepted all 632 selected records, with zero rejected or duplicated records in the selection. It flagged 435 records with missing fields. Review the [upstream notice](../../public/catalog-data/UPSTREAM-NOTICE.md), [license](../../public/catalog-data/LICENSE.txt), and [selection manifest](../../data/catalog/discovery-selection.json).

All 632 default product visuals are category illustrations. The image schema accepts a reviewed local WebP, AVIF, PNG or JPG with intrinsic dimensions, alt text, license, source and credit. Images load lazily. A missing or failed image uses the category illustration. External photos, logos and storefront assets require a separate rights review. The supported dataset paths cover the eight primary categories. Accessories retain their existing requirements context in the builder. Catalog entries for case fans, monitors, networking or expansion cards, USB and display adapters, tablets and UPS equipment await licensed specification evidence.

## Search, filters and fit

The eight dedicated category routes support category-specific ranges, multiple values within a facet, and multiple combined facets. Selections are saved in the URL, including individual filter removal, reset, grid or list view, and pagination. The curated catalog supplies bounded facet choices, including common values for the optional database view. The database returns at most 24 rows per page, with a maximum of 100 pages. Legacy `source=optimizer` URLs resolve within the unified catalog. The explicitly selected demo keeps its fictional records and labels.

Search normalizes case, punctuation and common aliases. It scores an exact model or MPN at 300, a prefix at 200, an exact family at 180, a compact substring at 150, and an all-terms match at 100. Model name and ID break query ties. Curated browse order without a search starts with a reproducible editorial selection. Optional typeahead waits 250 ms, uses the curated dataset, and offers up to six suggestions after three characters. Full SQL searches use existing revision, category and manufacturer scoping. Functional indexes or PostgreSQL trigram search could improve high-cardinality name queries after hosted measurement and exact-identifier checks. Current string matching does not use a trigram extension. [PostgreSQL trigram documentation](https://www.postgresql.org/docs/current/pgtrgm.html)

Release-year sorting uses documented release dates at year resolution. Benchmark sorting requires a selected Blender protocol with evidence for at least two identities. Candidate badges distinguish verified applicable rules, incompatible parts, and incomplete evidence. Compatibility filtering is scoped to the displayed results and ranks no unseen parts. Confirmed specifications can narrow retrieval before the existing compatibility engine evaluates a bounded page.

## Building and buying

Manual Builder groups the eight parts in rows. The category picker uses the current draft, preserves exact replacement targets and locked parts, and supports additional memory kits and storage devices. The sticky, collapsible draft summary uses existing quantity, budget, inventory and shipping calculations. It keeps known subtotals, unpriced units and unresolved mandatory findings visible. Saving across devices still requires the authenticated owner workspace.

Compare up to four products from one category. The shareable comparison shows specifications, dimensions, current draft fit, price and shipping evidence, and comparable benchmarks. Highlighted values identify differences. The Upgrade Advisor remains the workflow for an existing-system assessment. The catalog has a keyboard-reachable horizontal comparison table on small screens.

The product detail connects the owner to existing manual pricing, price history, inventory, purchases, watches and Deal Finder. Current delivered-price sorting is scoped to the displayed page and requires at least two fresh comparable prices with known shipping. Owner-entered and authorized quotes retain condition, provenance and freshness. Budget totals require the existing pricing and tax evidence. Public visitors get explicit unchecked prices. No ordinary search, filter, comparison, or generation starts a retailer call.

The optimizer retains the 131-part seed. It adds up to 16 curated records per category and can optionally include up to 12 per category from the owner-authorized database route. The database ranks up to 80 per category across cohorts for the final shortlist. Scoring uses known requirements and useful specification coverage, measures where appropriate, and socket, form factor, capacity or graphics-processor diversity. Known conflicts can exclude parts. Unknown facts and unknown prices remain visible to the worker. Saved or locked draft and owned quantities feed the existing deterministic evaluation.

## Verification scope

Public browser coverage exercises filter URLs and browser history, comparison, starting an $800 component draft, draft persistence, lock behavior and the synthetic Ubuntu CUDA workflow. Automated accessibility covers keyboard dialog controls, both themes, mobile reflow and emulated 200% zoom. A synthetic owner test uses local disposable PostgreSQL for private purchase and watch operations. Real hosted OAuth, database grants and retailer activation remain independent approval and verification milestones.

## Measurements

The normalized discovery snapshot is 688,228 bytes uncompressed and 75,367 bytes with gzip. The prior default snapshot was 28,117 bytes uncompressed. The catalog serves specifications page by page. The browser does not download the discovery snapshot on initial navigation. The catalog has no product artwork requests.

Twenty warm local calls against the same 26,377-record disposable PGlite import and against the in-memory snapshot produced the following timings. The full-catalog name query evaluated normalized aliases within its GPU category. The plain category query used the existing category/name index. Hosted connection startup and network latency are outside this measurement.

| Operation                              |    Median |       p95 | Returned rows |
| -------------------------------------- | --------: | --------: | ------------: |
| Curated GPU alias search               |   1.12 ms |   1.46 ms |             7 |
| Curated AMD AM5 processor facets       |   0.27 ms |   0.54 ms |            10 |
| Curated CUDA workstation shortlist     |   1.02 ms |   1.67 ms |           126 |
| Full PGlite GPU alias search           |  89.27 ms |  96.17 ms |            12 |
| Full PGlite AMD AM5 processor facets   |   3.92 ms |   4.86 ms |            12 |
| Full PGlite CUDA workstation shortlist | 240.35 ms | 257.13 ms |            96 |

Across three fresh local Chromium pages, the catalog document loaded in 215–531 ms and applying the processor filters took 129–148 ms to reach the updated cards and active filters. Initial encoded JavaScript was 243.1 KiB, up from 218.9 KiB in the earlier local Phase 9 sample, with zero catalog image or snapshot requests. Page JavaScript heap after filtering was 14.0–14.5 MiB. In the Ubuntu workstation workflow, the 128-record public shortlist returned 889 ms after the Generate action including UI and HTTP overhead. Results appeared in 1.74 seconds, and the page heap measured 14.8 MiB. These are local browser samples against the optimized build.

## Screenshots

The before captures show the Phase 9 main branch. The after captures show the Phase 10 Webpack production build using the credential-free catalog. Chromium used fixed desktop, tablet and phone viewports.

| View                            | Before                                                                            | After                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Catalog, desktop 1440 px        | [Before desktop catalog](../archive/phase-10/visuals/before-catalog-desktop.webp) | [After desktop catalog](../archive/phase-10/visuals/after-catalog-desktop.webp) |
| Catalog, tablet 768 px          | [Before tablet catalog](../archive/phase-10/visuals/before-catalog-tablet.webp)   | [After tablet catalog](../archive/phase-10/visuals/after-catalog-tablet.webp)   |
| Catalog, phone 390 px           | [Before phone catalog](../archive/phase-10/visuals/before-catalog-phone.webp)     | [After phone catalog](../archive/phase-10/visuals/after-catalog-phone.webp)     |
| Manual Builder, desktop 1440 px | [Before desktop builder](../archive/phase-10/visuals/before-builder-desktop.webp) | [After desktop builder](../archive/phase-10/visuals/after-builder-desktop.webp) |
