# Phase 12 builder and purchasing

## Baseline

The starting main revision is `0c456f3155928e1a10581f2a5a7694e3732a6fc3`. PR #13 is merged. The main CI and the final synthetic owner workflow passed. The public Netlify site reported that revision in demonstration mode with a private, no-store 401 for anonymous owner operations. The baseline review covered the dashboard, AI and Manual Builder, category and product pages, both comparisons, the optimizer, Deal Finder and the saved-build gate. The direct PCPartPicker routes were unavailable during inspection. Public build-list documentation illustrates the choice and comparison interactions considered here. [Public interaction reference](https://storage-asset.msi.com/event/mb/2017/pcBuild_landing/pdf/en/How%20to%20Build%20a%20PC%20E%20Book.pdf#page=24)

## Component selection and editing

Hardware discovery and regular browsing use the existing grid by default. Explicit builder pickers use a compact category-specific table. The layout override is in the URL and stays with filtering, sorting and pagination. The header sorts the current page using the named primary field for each column, with unknown values last. The filter sidebar still sorts or filters the catalog through its provider. In narrow views, rows stack and a dropdown exposes the same page-level sorting. Compare checkboxes select up to four parts in the same category. Read the existing comparable benchmark cohort details in Hardware Comparison.

The picker binds to the exact draft component when replacing. A stale ID requires returning to the build. An add or replace returns to the corresponding Manual Builder section. The component list follows CPU, cooler, board, memory, storage, graphics, case and PSU, followed by fans, screens, and accessories. Compatibility uses bounded page candidates, distinguishes evidence gaps from known conflicts, and keeps those products available for exploration. Changing the motherboard clears its prior BIOS and revision. Paid components have a client-side acquisition guard plus the existing server transaction check. Editable components keep quantities, positions and locks. A build can export a plain-text parts list. Saved builds handle rename, duplicate, compare, budget and purchasing progress. Generated builds offer a component table with review actions that apply the generated draft before revising one exact component or adding a lock.

## Bundles and cart estimates

An owner can enter an exact bundle or checked cart without retailer credentials. Each record identifies every component and quantity, the retailer and seller, condition, stock, ZIP, delivery terms, timestamp and expiry. A source link is optional for a manually checked offer and is never fetched. The record lives in existing build planning settings. Browser storage can retain owner-entered planning data, and a resumed private build keeps edits in memory until saved. Provider prices still follow the existing transient quote rules. No payment, reseller account, provider key or raw response is stored. A fixture label is reserved for synthetic tests and fictional builds.

The calculator considers up to eight order records, with at most 256 subsets. A bundle must cover each included SKU's exact remaining purchase quantity. The solver excludes duplicate components and overlapping promotion groups. Mixed plans can use bundles and individual offers for distinct SKUs. Cart terms apply only to the listed components and require current exact offers from the same seller, retailer, marketplace classification and condition. Individually quoted shipping stays separate unless checked order terms apply. A discount requires confirmed coupon eligibility, and free-shipping thresholds use the post-discount item subtotal. Membership, quantity, availability and delivery ZIP constraints still apply. An order-level amount is recorded once. Some lines can remain unpriced, and unknown shipping or tax keeps the applicable total unresolved. Recorded checkout totals remain authoritative.

The optimizer considers eligible purchase plans only for the selected parts. Promotions cannot override compatibility, locked configurations or a strict ceiling. Search pruning allows for potential discounts so an individual quote cannot rule out a covered component too early. The purchase planner compares independent checkout, known item subtotal, known delivered subtotal before tax and fewer orders. Order count assumes each standalone quote needs its own order. Checked totals remain manual evidence. Actual spending remains in the purchase ledger and checking a plan creates no purchase. Current limits include exact-quantity promotion coverage, one deterministic quote per included cart item, and the eight-record bound. Store offers can change after a manual check.

## Evidence and imagery

The versioned manufacturer layer adds 15 records without changing the pinned 634-part snapshot. Reviewed CPU or firmware entries now cover seven of 90 motherboards, up from four. Known active-display limits cover ten of 108 GPUs, up from eight. Counted PSU connector evidence covers two of 72 models, up from one. This count describes evidence presence for at least one exact applicable product or pairing. The Corsair RM650e review distinguishes shared cable connectors from independent routes. The Ryzen 5 7600 and Ryzen 7 7800X3D join the existing Ryzen 5 5600G with exact, visibly marked CC0 1.0 package photos by FritzchensFritz. The 96 px WebP thumbnails are local, and the detail views retain attribution, source and fallback illustrations. [Ryzen 5 7600 source](<https://commons.wikimedia.org/wiki/File:AMD@5nmCCD(6nmIOD)@Zen4@Raphael@Ryzen_5_7600@100-000001015_BQ_2246SUY_9LS4795W20142_DSCx01.jpg>) · [Ryzen 7 7800X3D source](<https://commons.wikimedia.org/wiki/File:AMD@5nmCCD(6nmIOD)@Zen4@Raphael@Ryzen_7_7800X3D@100-000000910_BS_2312PGY_9LW3390030138_DSCx01.jpg>)

The Ubuntu workstation example remains provisional. The reviewed RTX 3060 and RTX 5070 variants have a four-display limit. An independent fifth route, exact pen driver state, installed firmware and under-$800 delivered pricing need verified evidence. The planner does not assume the converter or another USB card is free. A saved build can use the existing SSD and protect purchased hardware independently of any price offer.

Reproduce the coverage comparison with the pinned snapshots and reviewed supplemental files.

```sh
git show 0c456f3:data/compatibility/manufacturer-v1.json > /tmp/rigpilot-phase-11-evidence.json
node --import tsx scripts/audits/audit-evidence.ts --manufacturer /tmp/rigpilot-phase-11-evidence.json
node --import tsx scripts/audits/audit-evidence.ts
```

## Browser checks and measurements

The screenshots show the starting Manual Builder and processor picker in the same empty draft. Each image shows Phase 11 on the left and Phase 12 on the right. The table wraps its cells into stacked rows on tablet and phone.

| Viewport            | Manual Builder                                                                | Processor picker                                                             |
| ------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Desktop, 1440 × 900 | [Before and after](../archive/phase-12/visuals/phase-12-builder-desktop.webp) | [Before and after](../archive/phase-12/visuals/phase-12-picker-desktop.webp) |
| Tablet, 768 × 940   | [Before and after](../archive/phase-12/visuals/phase-12-builder-tablet.webp)  | [Before and after](../archive/phase-12/visuals/phase-12-picker-tablet.webp)  |
| Phone, 390 × 844    | [Before and after](../archive/phase-12/visuals/phase-12-builder-mobile.webp)  | [Before and after](../archive/phase-12/visuals/phase-12-picker-mobile.webp)  |

Theme, grid override, sorting, keyboard comparison, exact return navigation and locks have Playwright coverage. Both views also reflowed at 320 CSS px, equivalent to the layout width of a 1280 px viewport at 400% zoom. The synthetic owner fixture verifies checked order review, existing SSD allocation, purchase recording and protection, and session revocation using disposable PostgreSQL.

On a local optimized build in Chromium, three fresh browser contexts loaded the credential-free catalog in 231–515 ms. Switching to processor results took 126–168 ms and the catalog used 11.5–15.0 MiB of JavaScript heap with 256.5 KiB of encoded scripts. Five sorts of 12 processor rows took 43–94 ms. The picker used 11.5 MiB of JavaScript heap, fetched two thumbnails, and made zero full-snapshot requests. The bounded workstation discovery returned 128 candidates in 858 ms, with the optimizer displaying results after 2.23 seconds and using 17.2 MiB of JavaScript heap. These are local sample timings.

With the 26,377-product snapshot in disposable PGlite, 20 warmed runs gave median and 95th-percentile times of 3.30 and 3.59 ms for processor facets, 88.83 and 107.37 ms for GPU alias search, and 220.99 and 245.51 ms for a 96-candidate constrained shortlist. The database used the category and name index for the plain category page query.

## Production activation

The product and planning paths are credential-free until the owner enables hosted services. Keep account plan review, migrations and recovery rehearsal, restricted runtime grants, pinned catalog import, owner OAuth verification and persistent quotas in the documented activation order. Run the first live retailer search only under explicit owner approval and the existing request ceiling. [Hosted checklist](../production/deployment.md#phase-11-activation-checkpoint)
