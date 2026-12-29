# Phase 11 hardware intelligence

## Baseline and reproducible audit

The inspected main revision was `7047f6f`. Its public Netlify deployment reported demonstration mode. The Phase 10 source contained 632 primary parts, 435 with at least one displayed field missing, and 29 compatibility records covering 17 subjects. The disposable pinned full import contained 26,377 components. The baseline Blender pack included 16 aggregates mapped to nine catalog IDs.

The discovery catalog now contains 634 primary parts. The two additions are the exact ASRock B550M Pro4 and B760M Pro RS/D4 records from the same OpenDB pin. The raw completeness count rises to 437 because both records have missing source fields. The supplemental pack adds 43 evidence records, bringing the total to 72 across 35 exact subjects, including accessories.

```sh
git show 7047f6f:public/catalog-data/discovery.json > /tmp/rigpilot-p11-base-parts.json
git show 7047f6f:public/benchmark-data/blender.json > /tmp/rigpilot-p11-base-benchmarks.json
node --import tsx scripts/audits/audit-evidence.ts --baseline --snapshot /tmp/rigpilot-p11-base-parts.json --benchmarks /tmp/rigpilot-p11-base-benchmarks.json
node --import tsx scripts/audits/audit-evidence.ts
```

The audit reports missing specifications by category and manufacturer. It separates displayed omissions from inputs commonly needed by rules. A missing disk RPM, for example, is ordinary for an SSD. A missing exact CPU support entry, four-DIMM speed limit or live display limit can affect a build. Counts indicate evidence presence somewhere for a model. A specific revision, pairing or firmware can still lack coverage.

| Gap                                                                            |   Baseline |   Phase 11 |
| ------------------------------------------------------------------------------ | ---------: | ---------: |
| Motherboards missing exact CPU support entries                                 |   86 of 88 |   86 of 90 |
| Motherboards missing a documented CPU firmware threshold or all-firmware entry |   86 of 88 |   86 of 90 |
| Graphics cards missing simultaneous-display limits                             | 106 of 108 | 100 of 108 |
| Graphics cards missing full dimensions                                         | 108 of 108 | 101 of 108 |
| Power supplies missing a counted connector inventory                           |   72 of 72 |   71 of 72 |
| Catalog parts with a mapped Blender aggregate                                  |          9 |         19 |

Prioritize exact board and CPU firmware entries, GPU active display limits and independently evidenced routes, then power cable inventory and simultaneous mechanical clearances. Motherboard memory ceilings alone leave CPU population speed, kit stability and rank rules unresolved. Source conflicts need a review even when the fields are populated.

## Evidence, price and identity

`data/compatibility/v1.json` remains the earlier evidence layer. `manufacturer-v1.json` adds reviewed individual hardware facts keyed by exact IDs. Each record names the model, identifies the manufacturer or publisher, and records source URL, retrieval and review dates, and reuse policy. Related CPU IDs, board revisions and firmware or driver versions are scoped independently. The runtime validates the packs, tracks which inputs support each rule, and preserves conflicting values. It exposes ordinary-language checks, scoped missing facts and source links on the product and build pages.

Key subjects include Ryzen 5 5500, 5600, 5600G, 7600, 8500G and 8600G, Core i3-12100, Core i5-12400, 12400F, 12500 and 13400, and the ASRock B550M Pro4, B650M Pro RS, B760M Pro RS DDR5 and B760M Pro RS/D4. Gigabyte B860M AORUS ELITE WIFI6E board revision 1.0 has limited board facts. Its pairing with Core Ultra 5 225 still needs an exact support entry. GPU coverage includes specific MSI RTX 3060, 4070, 4060 Ti, 5060 Ti and 5070 boards, ASRock RX 6600 Challenger D and Sapphire RX 7600 PULSE. ASUS AP201 TG and Fractal Pop Mini Air add limited mechanical facts. The PSU and storage facts cover the be quiet! Pure Power 12 650W and WD Black SN770 1TB.

ASRock publishes exact boot-support rows. Listed support on all vendor firmware is distinct from a minimum version and an unknown installed version. The reviewed boards do not establish hybrid graphics behavior on their own. The Ryzen 5 8500G DDR5 memory ceiling disagrees with its pinned catalog record and remains unresolved. The Ryzen 5 8600G source lists 5200 MT/s for two DIMMs and 3600 MT/s for four in the specified populations. Neither a kit label nor an EXPO profile proves actual operating speed. [ASRock B650M support list](https://www.asrock.com/mb/productGet.asp?cat=CPU&Model=B650M%20Pro%20RS) · [AMD Ryzen 5 8600G specifications](https://www.amd.com/en/products/processors/desktops/ryzen/8000-series/amd-ryzen-5-8600g.html)

The RTX 3060 Ventus 2X 12G provides four simultaneously active displays. Its connectors and limit come from the same board specification. Wacom's DTC141 uses a native DP Alt Mode USB-C path with data and power, or the ACK45719Z's separate HDMI, USB and external power path. The Linux Wacom device table documents the specific pen input device. The desktop still needs the matching userspace mapping and application support. A fifth simultaneous path needs its own hardware, BIOS and OS evidence. [MSI RTX 3060 specification](https://www.msi.com/Graphics-Card/GeForce-RTX-3060-VENTUS-2X-12G/Specification) · [DTC141 connection guide](https://support.wacom.com/hc/en-us/articles/34981331476759-How-do-I-connect-the-Wacom-One-14-DTC141-to-a-computer) · [Linux Wacom device IDs](https://github.com/linuxwacom/input-wacom/wiki/Device-IDs)

The product page labels evidence review and conflicts and lists missing source fields. Checked prices retain seller, condition and date. Store shipping stays unknown until the owner checks the actual offer and destination. The manual workflow uses the existing owner-only offer and ledger operations. Exact matching now distinguishes D4 motherboard and Core Ultra suffixes.

## Planning cohorts and accessories

Ten sets cover AM4, AM5, LGA1700 DDR4 and DDR5, provisional LGA1851, office, gaming, CUDA, Ubuntu development and compact Micro-ATX. The sets share 30 exact catalog IDs. The brief's 80–150 target remains a future review goal. Model membership and reviewed records influence bounded retrieval and worker selection. The worker evaluates requirements, evidence, costs and locks. Unknown prices or sparse evidence can still qualify for exploration.

Six accessories across five categories ship in a separate registry. They include Noctua NF-P12 redux-1700 PWM and NF-A14 PWM fans, Dell P2422H, Wacom One 14, its converter kit, and StarTech PEXUSB3S44V. Build settings retain selected and owned quantities. Planned units flow through the existing budget logic and owner inventory/purchase records. The fan check considers unoccupied positions. Mixed mounts, radiator overlap and headers may require review. The monitor uses its documented mode and input paths. The USB card needs a physical/electrical x4 slot and separately evidenced OS support. The converter counts toward cost when selected and requires separate video, USB data and external power. The app leaves network adapters, docks, cable SKUs and UPS equipment outside this curated set.

| Scenario                | Starting point                                                                                                                      | Remaining verification                                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Budget office           | Ryzen 5 5600G and ASRock B550M Pro4, DDR4 and SN770                                                                                 | Installed P1.80 or later listed firmware, physical fit, display path and checked prices                                                       |
| Budget gaming           | Ryzen 5 5600 and ASRock B550M Pro4 with RX 6600 Challenger D and AP201 TG                                                           | The 269 mm card fits the reviewed 338 mm length limit. Check the installed P2.30 or later listed BIOS and simultaneous cable/cooler clearance |
| Ubuntu workstation      | Ryzen 5 7600 and ASRock B650M Pro RS, 64 GB DDR5, SN770, reviewed PSU and AP201 TG, RTX 3060 Ventus 2X 12G or RTX 5070 Ventus 2X OC | Both cards have a four-display cap. Verify a fifth path, installed BIOS, driver/toolkit, pen mapping and strict below-$800 delivered pricing  |
| Existing hardware reuse | Keep a locked processor and reuse the existing assigned SN770                                                                       | Count the owned SSD once and check item, shipping and tax evidence for the remaining purchases                                                |

The 5600G boxed SKU includes the AM4 Wraith Stealth. The gaming scenario rejects an enclosure whose documented clearance is below 269 mm. The Ubuntu variant with a Core i5-12400F cannot source a fifth screen from its motherboard. The Ryzen 7600 variant still needs independent hybrid-routing evidence, and the Wacom pen path needs installed kernel and libwacom information. In the reuse case, unavailable stock cannot reduce the purchase quantity. Any estimated component draw is labeled as an estimate. Each example leaves unstated prices, destination shipping and tax unresolved.

## Product images and benchmarks

One of 634 primary products has a reviewed photograph, the Ryzen 5 5600G. The heat spreader shows the exact processor marking. FritzchensFritz published the photo under CC0 1.0. The local 719 × 720 WebP preserves attribution and the original source link. Other cards and accessories use category illustrations. Manufacturer specifications are cited as individual facts. Manufacturer and retailer artwork needs separate permission. [Photo and license record](https://commons.wikimedia.org/wiki/File:AMD@7nm@Zen3@Cezanne@Ryzen_5_5600G@100-000000252_EF_2127SUS_9JP9827S10002_DSCx1.jpg)

The pinned CC0 Blender archive was reprocessed with reviewed desktop identity mappings. Thirty aggregates cover 12 CPU and seven GPU catalog IDs. The scene, rendering workload, protocols, sample counts and original aggregates are retained. Java, Python and CUDA application results still require comparable owner measurements. [Local benchmark recording](performance-ownership.md#owner-controlled-benchmark-workflow)

## Performance and storage

The manufacturer supplement is 41.5 kB uncompressed and 4.8 kB with gzip. Both evidence packs together are 63.7 kB uncompressed. The accessory registry is 2.2 kB and the one local photo is 122.4 kB. Catalog search operates on the server and sends only a page of results or a bounded candidate shortlist to the browser.

The local compatibility harness sampled 2,000 iterations on Node 24. One full draft took 0.60 ms median and 1.07 ms at p95. A page of 24 candidate fit checks took 15.40 ms median and 35.65 ms at p95. Curated in-memory search across 634 parts took 6.33 ms median and 9.37 ms at p95. [Compatibility harness](../../scripts/benchmarks/benchmark-compatibility.ts)

With the full pinned catalog in disposable PGlite, the scoped CPU facet query, GPU alias search and 96-item workstation shortlist took 6.97 ms, 111.03 ms and 289.25 ms at p95, respectively, over 20 samples each. These measurements describe the local test database.

Across three fresh Chromium pages on the local production build, the catalog's load event finished in 220–494 ms. Processor filter changes appeared in 119–150 ms, and the active page used 12.7–15.3 MiB of JavaScript heap. Initial encoded JavaScript was 249.8 KiB with no discovery snapshot or image request on the first page. The 128-product workstation shortlist returned in 893 ms, and results appeared 2.25 seconds after clicking Generate. The optimizer page used 15.9 MiB of JavaScript heap. The mobile accessory layout fit its 390 px viewport and passed axe checks in both themes.

[Ryzen 5 5600G before](../archive/phase-11/visuals/phase-11-product-before.webp) · [After](../archive/phase-11/visuals/phase-11-product-after.webp) · [Mobile accessory catalog](../archive/phase-11/visuals/phase-11-accessory-mobile.webp)

## Hosted activation and next milestone

The deployment checkpoint verifies a public revision and confirms anonymous owner routes return private no-store denials. Account plans, hosted migrations, private grants, owner sign-in and actual retailer offers require separate owner access and approval. The [owner activation checklist](../production/deployment.md#phase-11-activation-checkpoint) specifies order and safeguards. The proposed next milestone is to validate the owner workflow on Free accounts, then collect exact five-display and joint case/connector evidence and comparable owner Linux workloads.
