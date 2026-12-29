# Phase 13 shopping workspace

Phase 13 starts from main revision `a96eeaea03af1a899669bbe21f0f89f4a1400a0d`, the merge of PR #14. GitHub main CI passed and Netlify reported the same revision in demonstration mode. The public catalog and build workflow were available on Netlify and on the local production build.

## From build to checkout

Open Shopping Plan from Manual Builder, the owner dashboard, or a saved build. It follows the active browser draft and its authorized ledger. The public view lists selected hardware, missing categories, planning quantities, and available compatibility findings. The owner view adds checked offers, price targets, paid orders, allocated inventory, and links to Purchase Tracker. Private data is loaded only after the server has identified the owner. Resuming a saved build and saving a revision use the existing workflow. Opening a product link leaves the ledger untouched.

The list distinguishes owned hardware, active paid units, outstanding units, and returns or cancellations. The calculation subtracts returned quantities and refunds recorded in the ledger and excludes intake when the originating purchase already covers a unit. Actual spending comes from the ledger. Estimates show unknown prices, tax and shipping separately. The optimizer refreshes the ledger, subtracts actual spending from the existing ceiling and authorized flexibility, and preserves locked, paid and assigned hardware. A saved revision must retain paid and allocated quantities that are part of the build. Release inventory or record a return through the existing workflows before changing a protected configuration.

## Prices and purchase strategies

The comparison evaluates individual checkout, lowest known item prices, known delivered prices before tax, fewer orders and checked bundles. All strategies use acquired quantities first. Retailer groups include seller identity and separate marketplace sellers. An ordinary group is a view of independent quotes. Combined costs require checked order terms and the exact quantities in Phase 12's bounded promotion model. Unknown charges stay unknown. The owner can record the seller, URL, product match, quantity, per-item shipping and tax, stock and local check time. Confirming free delivery requires a checked ZIP and an explicit checkout confirmation. Durable price history accepts owner entries and purchase records. Provider results remain subject to existing retention and quota rules.

Purchase targets use the existing Watch record. The preferred item price, item and delivered maxima, preferred purchase date, willingness to wait and priority are optional. A delivered target requires current shipping evidence. The displayed priority reflects known fit issues, availability, price freshness, targets, budget and owner inputs. Purchase decisions still use checkout totals and the store's terms.

## Review alternatives

The optional pass loads the bounded optimizer shortlist and public benchmarks on demand. It also considers reusable inventory. It evaluates up to 20 candidates and shows up to four without changing the active build. A lower delivered price requires comparable current offers. A performance difference requires the same benchmark protocol and a defensible hardware identity. Lower component ratings are distinct from measured wall draw. An increase in supported displays requires reviewed limits. The exact replacement picker and existing product and build comparisons handle subsequent changes. Multi-part DDR4 and DDR5 platform changes use the existing Build Optimizer and comparison flow.

## Exact evidence and five-display workstation

The audit counts 92 compatibility records across 45 exact subjects. Current evidence covers at least one CPU pairing for 7 of 90 boards, active-display limits for 12 of 108 GPUs, and counted connectors for 4 of 72 PSUs. Reviewed records include both 8 GB and 16 GB MSI RTX 4060 Ti variants, Corsair RM750e and RM850e 2025 cable tables, and the exact ASRock B650M-H/M.2+ integrated output specifications. The Corsair records conservatively count the independent PCIe cable and a native 12V-2x6 route. The alternate dual PCIe cable shares the latter's PSU-side port. [MSI GAMING X TRIO 8G](https://us.msi.com/Graphics-Card/GeForce-RTX-4060-Ti-GAMING-X-TRIO-8G/Specification) · [MSI GAMING SLIM 16G](https://www.msi.com/Graphics-Card/GeForce-RTX-4060-Ti-GAMING-SLIM-16G/Specification) · [Corsair 2025 cable guide](https://www.corsair.com/us/en/explorer/diy-builder/power-supply-units/corsair-rme-series-2025/) · [ASRock B650M-H/M.2+](https://asrock.com/mb/amd/B650M-HM.2%2B/)

A candidate arrangement is four screens on the dedicated GPU and the Wacom One 14 on the exact board's HDMI output via Wacom's ACK45719Z converter, with separate USB data and power. The board outputs require a processor with enabled integrated graphics. The exact paired BIOS setting, concurrent Ubuntu outputs and Linux pen behavior still need a physical test. Verify the five modes concurrently, plug the pen and USB devices into the intended ports, and check CUDA in the same session. The converter is tracked as a separate line. The Wacom path requires independently verified video, pen data and power. The accessories registry now has ten entries, including exact DisplayPort and HDMI cables, a powered USB data hub, and a USB-C source to DisplayPort monitor cable. [Wacom connection instructions](https://support.wacom.com/hc/en-us/articles/34981331476759-How-do-I-connect-the-Wacom-One-14-DTC141-to-a-computer) · [Wacom converter](https://estore.wacom.com/en-us/wacom-converter-kit-ack45719z.html)

The benchmark importer reprocessed the pinned CC0 archive with Ubuntu 22.04 as a separate cohort. It added one rendering aggregate and retained 19 catalog identities across 31 aggregates. Blender results describe rendering under the recorded protocol. Java compilation, Python development and CUDA require their own measurements. The existing private Benchmark Explorer accepts owner measurements for those test protocols.

## Exact photographs

Eight of 634 primary products have licensed photographs. Five are new in Phase 13. They show the exact model markings of the Intel Core i5-12400F, i7-12700K and i7-13700K, and AMD Ryzen 5 8500G and Ryzen 9 5900X. The 8500G image is a crop from a licensed real video frame. Every released photo has exact catalog identity, credit, source, license, display dimensions and descriptive alt text. These files are stored locally as WebP, with separate 96 px thumbnails. The source page and linked license give credit and record the adaptation on the product page. CC BY-SA derivatives retain the original photo license. The approved images and thumbnails total 640,098 bytes. The other 626 primary components and the accessories use category artwork. [12400F photo](https://commons.wikimedia.org/wiki/File:Intel%40intel7%2810nmESF%29%40AlderLake%40ADL-S%286P%2B0E%29%40i5-12400F%40SRL5Z_DSCx01%40VIS_%2852402436460%29.jpg) · [12700K photo](https://commons.wikimedia.org/wiki/File:Intel_CPU_Core_i7_12700K_Alder_Lake_top.jpg) · [13700K photo](https://commons.wikimedia.org/wiki/File:Intel_Core_i7_13700K.jpg) · [8500G source frame](https://commons.wikimedia.org/wiki/File:Video_zu_den_AMD_Ryzen_8000-CPUs_%28%D0%9C%D0%BE%D0%B9_%D0%9A%D0%BE%D0%BC%D0%BF%D1%8C%D1%8E%D1%82%D0%B5%D1%80%29_07.png) · [5900X photo](https://commons.wikimedia.org/wiki/File:AMD_Ryzen_9_5900X_by_BugWarp_01.jpg)

An image requires a matching model and reviewable redistribution rights. Similar models, unlicensed manufacturer and retailer images, and generated replacements do not enter the manifest. Owners can contribute photos they have permission to release under a supported license. Use this report to see the remaining catalog queue.

```sh
node --import tsx scripts/assets/audit-images.ts --missing
node --import tsx scripts/audits/audit-evidence.ts
```

## Browser captures and measurements

The Manual Builder comparison shows Phase 12 on the left and Phase 13 on the right with the same processor selected. The Shopping Plan captures show the public draft after following the new action.

| Viewport            | Manual Builder                                                                | Shopping Plan                                                          |
| ------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Desktop, 1440 × 900 | [Before and after](../archive/phase-13/visuals/phase-13-builder-desktop.webp) | [New view](../archive/phase-13/visuals/phase-13-shopping-desktop.webp) |
| Phone, 390 × 844    | [Before and after](../archive/phase-13/visuals/phase-13-builder-mobile.webp)  | [New view](../archive/phase-13/visuals/phase-13-shopping-mobile.webp)  |

In local production Chromium, Shopping Plan rendered its selected processor in 229 ms on the desktop viewport and 258 ms on the phone viewport. The on-demand alternative pass took 99–104 ms, including its first local data load. The shopping page transferred 270.3 KiB of encoded scripts and used 27.2–28.6 MiB of JavaScript heap. The checked workspace routes made zero private requests in public mode. The optimizer retrieved 128 candidates in 837 ms and displayed results in 2.21 seconds using 17.8 MiB of heap.

The full pinned catalog contains 26,377 records. In 20 warmed queries on disposable PGlite, processor facets had a 3.56 ms median and 4.13 ms 95th percentile. GPU alias search had an 84.08 ms median and 96.11 ms 95th percentile. The constrained 96-candidate shortlist had a 208.44 ms median and 217.80 ms 95th percentile.

Thirty local runs with eight explicitly synthetic promotions measured a 0.011 ms median for acquisition, 0.831 ms for the maximum 256 promotion subsets and a separate item-price strategy, and 0.001 ms to group the base strategy. The eight thumbnail files total 13,048 bytes. These numbers describe the local test setup.

## Hosted validation

Use the existing [deployment checklist](../production/deployment.md#phase-11-activation-checkpoint). Verify the live build revision, then confirm provider plans and zero overages in the owner dashboards. Rehearse restore, migrations and grants on a disposable Neon branch. With owner approval, apply migrations and verify a restricted runtime identity and the pinned import. Verify the real GitHub owner, another account's denial, session revocation and shared quota counters. Separately authorize the first exact Ryzen 5 7600 SerpApi search. The existing ceiling is two chargeable requests plus the free Account check. Capture actual requests and evidence for variant, seller, condition and shipping before reporting results. The authenticated smoke workflow uses disposable PostgreSQL and synthetic records.
