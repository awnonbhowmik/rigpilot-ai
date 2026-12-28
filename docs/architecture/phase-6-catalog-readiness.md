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

The normalized full pool totals approximately 20.8 MiB as compact JSON. The 94-row targeted pilot imported into a disposable PGlite database. Its component table and indexes occupied 328 KiB, and the four catalog tables together occupied 472 KiB after one import. The pilot's normalized JSON is about 102 KiB. A simple pilot per-row extrapolation puts a full component table and indexes near 92 MiB. Actual PostgreSQL storage after import is sensitive to record mix, indexes, TOAST, and administrative history. Database compute, transfer, search latency, and deploy asset size must be measured with a disposable database before publishing a larger pool. Public sample mode avoids hosted catalog database consumption.

## Proposed bounded expansion

1. Begin with reviewed AM4/AM5 and LGA1700/LGA1851 cohorts. Select mainstream and older economical components with exact model numbers. Include low-power and compact options across case and cooling types.
2. Review the existing 94-record pilot. Add vetted selections toward 100–200 candidates grouped into buildable platform pools. Record exact CPU and board support, firmware ordering, storage/expansion lane dependencies, cooling and electrical clearances, PSU cables, and display output limits for the intended cohorts.
3. Use the pinned `--selection` import, license controls, and an administrator-owned disposable database. Measure rejection, incompleteness, storage and query time before promoting the subset. See the [existing catalog workflow](hardware-compatibility.md#catalog-expansion).
4. Keep the credential-free first-load bundle small. Expose opt-in catalog cohorts and preserve evidence versions and provenance. Add real price tiers only after owner search and quota controls are verified.
5. Gate hard optimizer constraints on independently reviewed, comparable evidence. Produce an unresolved result when the selected pool cannot prove a mandatory requirement, and distinguish that from a proven conflict.

The full source pool stayed outside the deployed catalog. The [upstream license and notice](hardware-catalog.md#data-and-license) still govern the pinned catalog.
