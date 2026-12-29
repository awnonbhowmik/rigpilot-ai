# Build optimization

Open AI Builder, interpret a request, review the brief and apply it. **Generate builds** opens the optimizer with confirmed requirements. Select a scope, enter any known owned quantities or quotes, and start generation. The optimizer loads a separate real-parts pool on demand. A credential-free fictional workflow is also available. Compare up to three generated configurations and review the exact Manual Builder changes before applying one.

## Model and search

For each part i, let xᵢ be its selected integer quantity and oᵢ the available owned quantity. Purchased units are pᵢ = max(0, xᵢ − oᵢ). Each build selects one CPU, motherboard, PSU and case. Memory and storage follow the draft and documented hardware limits. A GPU and separate cooler may be omitted when evidence supports integrated graphics and a boxed cooler. Unresolved installation requirements, including required accessories, block verified eligibility.

Locked draft entries fix xᵢ and retain the part snapshot. Declared owned entries participate in every candidate. New purchases and the separately recorded prior and replacement values for owned hardware remain distinct. Phase 4 checks exact CPU support, firmware, memory, topology, physical fit, power, cooling and operating system compatibility. CUDA and pen-display video, data and power follow the same rules. Existing BIOS and revision settings apply to the original board.

The worker filters explicit mandatory conflicts, narrows categories in platform and generation groups, then expands partial builds in deterministic order. It prunes known conflicts that later decisions cannot repair. Complete candidates get the full rules, including display and connector allocation. Missing evidence can survive as a provisional result. The lower bound adds the cheapest usable item charge for every remaining required category and unavoidable fixed purchase. Missing prices contribute zero to this bound only. The bound applies to the evaluated quote set.

| Scope    | Max per category | Beam | Choices | Completed builds | Worker time budget |
| -------- | ---------------: | ---: | ------: | ---------------: | -----------------: |
| Quick    |                8 |   12 |     900 |               36 |              1.6 s |
| Standard |               12 |   24 |   2,400 |               72 |              3.5 s |
| Wider    |               24 |   40 |   4,800 |              100 |              6.0 s |

The beam round-robins platform, board and GPU groups. Memory and storage branches include representative single, repeated and mixed configurations. Candidate caps, beam truncation, sampled quantities, completion count and time can exclude feasible builds. Ordering is repeatable for equal inputs and reached limits. A clock cutoff can yield different coverage across devices. Cancel terminates the worker. A failed search distinguishes exhausted bounds from infeasibility in the evaluated pool and names observed rejection reasons.

## Purchasing

Compute the amount C in integer USD cents as the sum of purchased quantities multiplied by unit item charges plus applicable unit shipping and tax. An inclusive ceiling uses C ≤ B and an exclusive ceiling uses C < B. An explicit floor requires C ≥ F. Confirmed flexibility can increase B. User-entered tax rates are estimates. Actual tax, shipping, stock and unpriced lines retain uncertainty. Unknown shipping never becomes a free-shipping claim. The optimizer evaluates one quote per SKU and quantity. Combined carts, order minimums and shipping bundles remain unresolved.

Stage A uses hardware and current admissible offers. Stage B shows unpriced lines, existing offers and items needing delivery or stock review. The owner chooses and authorizes the search plan. A maximum of four components can use up to two provider requests each. The UI checks both quotas and the cooldown. Each provider call still uses the server-side PostgreSQL reservation and owner session checks. Stage C is an explicit rerun with new evidence. Anonymous users can enter checked quotes locally with a 24-hour freshness window.

The optimizer applies retailer, seller, condition, membership, destination ZIP, fulfillment, stock, freshness, and exact or previously confirmed product evidence. Quotes and selection state live in tab memory. Applying a configuration revalidates the evidence and saves the reviewed hardware draft. Manual Builder recomputes compatibility and displays a purchase estimate from checked prices. Existing owner selections continue through the retailer workflow. Expired selected quotes require a refresh or checked price.

## Ranking and Pareto analysis

Confirmed weights are normalized to sum to 100. Increasing objectives scale over the common cohort range as (value − minimum) / (maximum − minimum). Decreasing objectives use one minus that fraction. Constant dimensions contribute their full assigned weight equally. The score sums supported weights only. Missing weights remain visible. Min–max ranges include outliers, which can compress other scores. Preference satisfaction is reported separately.

| Objective        | Direction | Evidence                                                              |
| ---------------- | --------- | --------------------------------------------------------------------- |
| Incremental cost | Minimize  | USD cents from comparable budget treatment                            |
| CPU and GPU      | Maximize  | Matching verified suite, version, workload and higher-is-better units |
| RAM and storage  | Maximize  | Recorded GiB and GB, including quantities                             |
| System demand    | Minimize  | Documented sustained watts                                            |
| Compactness      | Minimize  | External enclosure litres derived from dimensions                     |
| Upgrade headroom | Maximize  | Unoccupied documented DIMM slots                                      |

CPU cores and GPU memory remain specifications. No benchmark records or electricity prices ship with this phase. A candidate dominates another when it is at least as good on every common axis and strictly better on one. Verified and provisional builds have separate frontiers. Economical leads with cost, Balanced uses weighted evidence and preferences, and Performance evidence requires comparable benchmarks. Capacity focused describes the alternative when benchmarks are unavailable.

## Catalog, verification and deployment

The Hardware Catalog uses the 634-part discovery snapshot by default. The optimizer starts from its 131-part seed (with the 24-part emergency fallback), then requests a bounded workload-aware shortlist when generation starts. An authenticated owner can also explicitly include candidates from the pinned PostgreSQL import. Both paths keep the search in the existing browser worker. The [Phase 10 catalog guide](catalog-modernization.md) specifies the shortlist rules and limits. See the [measured import and expansion procedure](../archive/phase-6/catalog-readiness.md).

The compatibility bundle includes 23 source-backed records covering nine exact catalog parts and four other subjects, including the Wacom One 14 and its converter. Coverage varies by model, revision and rule. The curated snapshot supplies part identity and provenance. The engine reports each check whose evidence remains unresolved.

Netlify Free needs no new variables for generation, comparison, and Manual Builder. The same-origin worker uses the worker-src CSP directive. Discovery requires the existing owner OAuth app, private PostgreSQL, reviewed Free SerpApi setup, and owner enablement. The private database role also needs read access to the imported catalog rows selected for discovery. GitHub Actions verifies source and builds. Browser tests run on demand.

Run `node --import tsx scripts/benchmarks/benchmark-optimizer.ts [disposable-database-directory]` under Node 24 for warmed workstation search and optional catalog timings. Unit tests independently enumerate a small feasible set, exercise hard and unresolved constraints, and test cent arithmetic, Pareto ranking and quote eligibility. Browser tests cover confirmation, worker generation, comparison, handoff, themes, and anonymous authorization.

The development benchmark used Node 24.24.0 on Linux with an Intel Core i7-10750H and about 62 GiB RAM. Each pool used 12 timed runs after a warm-up. These are local measurements of the search logic. Resident memory is the cumulative Node process, including parsed snapshots and runtime.

| Pool | Choices | Compatibility evaluations | Rejections | Completed | Displayed |   Median |      p95 |
| ---: | ------: | ------------------------: | ---------: | --------: | --------: | -------: | -------: |
|   24 |     571 |                       547 |        126 |        72 |         3 |   295 ms |   449 ms |
|   73 |   1,645 |                     1,621 |        619 |        72 |         3 |   909 ms | 1,073 ms |
|  131 |   1,885 |                     1,861 |        828 |        72 |         3 | 1,549 ms | 2,801 ms |

The 131-part run reached the category, beam, combination, iteration and completed-build limits. Its 24 eligible-to-review results were provisional and three distinct profiles were displayed. The Node process used about 333 MiB of resident memory by the final run.

The Ubuntu scenario preserves the strict $800 ceiling, four monitors plus one Wacom One 14, CUDA, Ubuntu, preferred 64 GiB and Micro-ATX, new parts, free home delivery and Micro Center exclusion. Missing display, compatibility and purchase evidence left the real configurations provisional. The fictional fixture produced a $496.00 parts-and-delivery example with a Sample Socket A Processor, 32 GiB DDR5 and a 2 TB SSD.

Phase 7 connects private inventory and time-stamped manual or permitted historical quotes to optimizer inputs. Phase 8 supplies comparable rendering cohorts and owner energy scenarios under separate provenance and licensing rules. See the [performance and ownership guide](performance-ownership.md) for benchmark-aware search, supported objectives, and measured coverage.

## Phase 11 candidate and accessory handling

Complementary platforms and documented specifications influence the bounded candidate shortlist. The worker still ranks ownership, compatibility, price eligibility and scoped benchmark evidence. Required catalog accessories and separately selected items are quantity-aware purchase lines. The optimizer proposes no automatic adapter or live lookup. Candidate details link to the checks that block verification. [Planning cohorts and limitations](hardware-intelligence.md)

Phase 12 evaluates checked bundles and seller-scoped combined orders within the bounded optimizer. See [pricing and order rules](streamlined-builder.md#bundles-and-cart-estimates).
