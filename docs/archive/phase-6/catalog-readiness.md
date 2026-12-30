# Phase 6 catalog readiness

The credential-free catalog still serves 24 real parts, three each in eight categories. This phase assessed all 26,466 category files at the committed BuildCores OpenDB revision `7ce5f4628daed5f9c3cc0c6c8ea6fe63a0b5b012`. The audit used the normalizer and duplicate checks on a temporary archive from the pinned Git commit. Eligible here means the pipeline accepted the source record. Compatibility and purchase eligibility require additional evidence.

| Category    | Eligible | At least one MPN | Upstream review timestamp |
| ----------- | -------: | ---------------: | ------------------------: |
| CPU         |      789 |              786 |                         9 |
| GPU         |    3,904 |            3,848 |                       407 |
| Motherboard |    3,693 |            3,586 |                       225 |
| Memory      |    4,888 |            4,846 |                       479 |
| Storage     |    3,500 |            3,494 |                        17 |
| PSU         |    3,313 |            3,290 |                        52 |
| Case        |    3,829 |            3,775 |                     1,032 |
| Cooling     |    2,461 |            2,422 |                       176 |
| Total       |   26,377 |           26,047 |                     2,397 |

The normalizer rejected 60 rows and suppressed 29 duplicates. Of the accepted rows, 22,242 lacked at least one displayed specification. Part numbers make model matching possible, but can still include regional variants or aliases. The reviewed compatibility bundle is much narrower and supports specific products and topologies. Exact board revision and BIOS, PSU connectors, storage and expansion sharing, case fit, and GPU display limits need product-level review.

Platform coverage includes AM4 with 98 CPUs and 520 motherboards, AM5 with 45 CPUs and 520 motherboards, LGA1700 with 59 CPUs and 612 motherboards, and LGA1851 with 14 CPUs and 194 motherboards. Those counts express socket membership. The GPU pool includes 1,027 AMD, 2,822 NVIDIA, and 55 Intel records. The available parts could support entry, midrange and higher-performance cohorts. Actual price tiers and availability need verified current offers. This phase made no retailer calls.

## Measured import

The Phase 5 pilot imported 94 rows and occupied 328 KiB for components and indexes. Phase 6 ran the full import in a new disposable PGlite PostgreSQL database. The CLI took 275,192 ms. The duplicate and rejection rates were approximately 0.11% and 0.23% of source files. About 84.3% of accepted rows had a missing displayed specification.

| Measurement                                  |                 Actual |
| -------------------------------------------- | ---------------------: |
| Component table and out-of-line storage      |       36,265,984 bytes |
| Component indexes                            |       24,862,720 bytes |
| Components including indexes                 |       61,128,704 bytes |
| All four catalog relations including indexes |       65,994,752 bytes |
| Compact, uncompressed full JSON              | Approximately 20.8 MiB |

Thirty warmed reads through the production SQL reader on local PostgreSQL gave median and p95 times of 56.61 and 63.23 ms for a Ryzen 5 name search, 18.87 and 22.45 ms for the GPU category page, and 0.48 and 0.73 ms for an exact ID. These measurements exclude hosted network, cold start and compute. Check the current plan limits and repeat measurements before opting into a broad deployment.

```sh
catalog_trial="$(mktemp -d)"
npm run catalog:dry-run -- --full --source /path/to/pinned-opendb
npm run db:local -- --directory "$catalog_trial"
npm run catalog:import -- --full --local --directory "$catalog_trial" --source /path/to/pinned-opendb
npm run catalog:stats -- --local --directory "$catalog_trial"
node --import tsx scripts/benchmarks/benchmark-optimizer.ts "$catalog_trial"
```

For an explicitly authorized administrative import on a separate database, set `DATABASE_ADMIN_URL` to the owner connection and omit `--local --directory "$catalog_trial"`. Verify the destination and license first. The public app never initiates imports.

## Curated pool update

The previous 24 bundled parts remain the default browse sample. The separate optimizer selection has 131 normalized rows with 94 incomplete, zero rejected and zero duplicates. It includes 18 CPUs, 17 boards, 16 RAM kits, 18 GPUs, 15 drives, 16 PSUs, 15 cases and 16 coolers. It adds older and newer Intel and AMD platforms, integrated graphics, Radeon and Arc, and several compact enclosures.

1. Start with the upstream part number and verify the pinned file and product identity. Add the category, file and SHA-256 to `data/catalog/optimizer-selection.json`.
2. Add precise manufacturer facts to the versioned compatibility bundle. Review CPU and board model/BIOS, memory, storage topology, cooler mounting, power connectors and physical display limits for the intended cohort.
3. Regenerate and validate with the pinned source. Review the asset and benchmark search coverage.

```sh
npm run catalog:dry-run -- --source /path/to/pinned-opendb --selection data/catalog/optimizer-selection.json --snapshot public/catalog-data/optimizer.json
npx prettier --write public/catalog-data/optimizer.json
```

The [upstream license and notice](../../architecture/hardware-catalog.md#data-and-license) govern both snapshots. Keep wider assets outside default page bundles and publish licensing and provenance with each expanded selection.
