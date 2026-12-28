# Performance, upgrades, and ownership costs

## Sources and reproducible import

The public pilot distributes normalized Blender Open Data aggregates under CC0 1.0 Universal. Blender offers a daily export and identifies its benchmark as Cycles rendering samples per minute. The reviewed ZIP included the CC0 legal notice and a format description. The dated manifest records the project and download URLs, archive size, SHA-256 digest, member name, retrieval time, and selected test configuration. Keep a copy of the verified ZIP if the import needs to be reproduced. The official latest download changes daily. [Blender export and license](https://opendata.blender.org/download) · [Blender benchmark method](https://opendata.blender.org/about/) · [CC0 legal code](https://creativecommons.org/publicdomain/zero/1.0/legalcode)

Phoronix Test Suite is an open-source runner. OpenBenchmarking.org publishes profiles and accepts optional uploads. Bulk redistribution rights for community result files were unverified, so this release uses owner-controlled local results from that suite only. Vendor specifications can document an identity or capacity where reviewed. Commercial charts, undocumented APIs, and results with unclear redistribution terms were excluded. [Phoronix Test Suite](https://github.com/phoronix-test-suite/phoronix-test-suite) · [OpenBenchmarking test profiles](https://openbenchmarking.org/tests/pts)

The importer accepts only the reviewed local snapshot. It verifies byte length and SHA-256, checks the archive notice, streams the named JSONL member, validates scoped rows, reports rejections and identity classification, deduplicates, aggregates, and writes a canonical snapshot. It stores no contributor identifiers, raw submissions, or unreviewed mappings. With a fresh scratch DB and a copy of the verified ZIP, use these commands.

```sh
trial="$(mktemp -d /tmp/rigpilot-bench.XXXXXX)"
npm run db:local -- --directory "$trial"
node --import tsx scripts/benchmarks/blender.ts --archive /path/to/reviewed.zip
node --import tsx scripts/benchmarks/blender.ts --archive /path/to/reviewed.zip --import --local "$trial"
```

Pass `--snapshot public/benchmark-data/blender.json` to regenerate the attributed deployment asset. Without `--import` the script does no database writes. An authorized remote administrator can use `--import` without `--local` after applying migrations. Use `DATABASE_ADMIN_URL` only in the administrative shell. Refreshing the source requires a new revision and review of its license, archive format, cohort definitions, and IDs. Embed the aggregate asset only and use the reviewed manifest to resolve the source snapshot.

The pilot scans 442,630 submissions and scopes 2,287. Of these, 123 match the reviewed hardware rules, 317 are ambiguous, and 1,847 are unmatched. There were zero scoped malformed rows or duplicate IDs. A minimum of three samples excludes 14 groups. The 16 published aggregate mappings retain 105 underlying submissions. They cover six CPU identities including one standalone processor and three GPU processor identities. Five CPU parts and four GPU boards map to 9 of 36 CPU/GPU entries and 9 of 131 total optimizer entries. Both RTX 5070 boards use the same processor-level evidence.

## Identity, aggregation, and comparability

IDs derive from the dataset, exact hardware identity, and protocol. CPU matching uses reviewed reported descriptors and the expected thread count. GPU matching admits reviewed desktop aliases and scopes observations to a graphics processor. Ambiguous VRAM variants, integrated graphics, mobile aliases, and missing topology stay unresolved. Multiple boards can share one processor observation only where the mapping is reviewed. Owner records can distinguish an exact catalog ID from a described processor and record laptop power limits, VRAM, and model. Keep board part numbers, regional variants and hardware revisions explicit when known.

The pilot selects Blender 4.5.0, its reviewed build hash, benchmark script 3.1.1 and hash, Monster scene and checksum, one device, 30 seconds, x86-64, and the exact Ubuntu 24.04, Mint 22.2 or Fedora Linux 42 cohort. CPU, HIP and OptiX form separate cohorts. The importer deduplicates within a cohort, computes an exact median, interpolated Type 7 quartiles, observed extrema, and sample mean and standard deviation using Welford’s method. It retains valid extremes and reports the observation count and date span. Dispersion describes this sample. Deriving confidence intervals or estimating a population-wide speedup would require additional sampling assumptions.

The Explorer traces the license, retrieval date, identity, protocol, sample count and range for each score. Comparison uses the same suite, version, test, workload, unit, backend, OS version, architecture, configuration, direction and cohort type. Controlled GPU comparisons also require a recorded driver. Mobile GPUs need a known configured power limit for a comparison. Blender’s observational data has heterogeneous driver, cooling, clock and power settings and warrants processor-level conclusions only. Community and controlled records stay in distinct cohorts. Official, independently reviewed, community, owner-measured, estimated and demonstration evidence have separate classifications.

Higher-is-better percentage change is `(candidate / baseline − 1) × 100`. Lower-is-better reduction is `(1 − candidate / baseline) × 100`, with a speed ratio of `baseline / candidate` for a timed test. Missing measurements or noncomparable protocols have no computed change. Performance per delivered dollar uses the reported throughput or tests per second for a timed job, divided by a positive verified cost. Upgrade value can express percentage points per incremental dollar. Fully owned parts with zero incremental cost have no ratio. Performance per watt requires matched owner-measured AC draw from the specific benchmark configuration.

## Optimization and upgrades

The optimizer selects one comparable CPU and GPU cohort per workload and OS. The browser fetches the small static aggregate asset only when needed. Eligible exact owner records stay in the authenticated tab and its worker. Candidate ordering considers known benchmark performance within a cohort while retaining bounded search slots for parts with missing scores. Compatibility, budget, validated quote boundaries, locks, and owned quantities still take precedence. Comparable metrics receive direction-aware normalization by range. The Performance profile uses an identified comparable subset when available and can fall back to recorded RAM and storage. Economical uses credible incremental cost, Balanced uses supported objectives, Energy efficient uses comparable complete owner energy scenarios, and Upgrade focused prioritizes reuse and DIMM headroom. Up to three distinct results appear. Ordering and the fixed limits make results reproducible for a given input and cap. Search results have no global optimality guarantee.

Rendering uses compatible rendering evidence. Development needs compilation or other relevant tests, gaming requires a specific game and settings, ML needs a relevant model or tensor workload configuration, and NAS needs workload-specific storage or power measurements. Capacity and compatibility may still be assessed when performance is unknown. Blender measurements alone support only the reviewed Cycles scene. The pilot includes no public Java, Python, game, CUDA framework, storage, networking, or whole-system energy scores.

My Systems records laptops, desktops, workstations, servers, NAS and custom machines. It links private saved builds and existing inventory without reserving or adding duplicate inventory. Upgrade Advisor examines an existing system against a saved build, optimizer candidate or manual draft. Test a replacement and review changed compatibility, reuse, delivered cost, and matching benchmark dimensions. The app withholds a verified recommendation when relevant checks, comparable gains, or pricing remain unresolved. A laptop may be a baseline even when no exact desktop catalog match exists. The Acer Predator acceptance scenario is a synthetic test fixture. A real owner can enter their hardware and supply their own evidence.

## Owner-controlled benchmark workflow

Use the same suite, profile version, workload, settings, OS, architecture and GPU driver on each machine. Record the power configuration, date, individual samples, unit and measurement direction. For rendering, download Blender Benchmark from its official site, select a matching Blender version, device and scene, run locally and decline upload. For Linux development, Phoronix Test Suite offers a timed kernel compilation profile. Pin one reviewed profile including the compiler, kernel target, and build configuration. A user can run `phoronix-test-suite run pts/build-linux-kernel-1.18.0` locally after reviewing prerequisites and can decline result upload. Choose project-documented storage or ML tests only if their inputs and units fit the intended work. Sustained runs can increase heat, fan noise, and energy use. Run on a stable power profile and plan for interruptions before starting. [Blender Benchmark](https://opendata.blender.org/) · [Linux kernel compilation profile](https://openbenchmarking.org/innhold/8132d7437cc2e45799668e543f4d067d71ead1af) · [Phoronix command reference](https://github.com/phoronix-test-suite/phoronix-test-suite/blob/master/documentation/man-pages/phoronix-test-suite.1)

Enter samples manually in My Systems or import a JSON array in the app format. Raw Blender and Phoronix reports require manual extraction. Imports accept up to 24 results at a time, each with up to 200 samples. The browser validates and previews the import before sending it to the protected endpoint. This abbreviated example shows a synthetic development entry. Replace the placeholder UUID with the My Systems profile ID and supply actual data only on a verified private deployment.

```json
[
  {
    "systemId": "00000000-0000-4000-8000-000000000001",
    "device": "cpu",
    "suite": "Synthetic compilation fixture",
    "version": "1.0",
    "workload": "development",
    "unit": "seconds",
    "classification": "owner-measured",
    "protocol": {
      "basis": "controlled",
      "test": "Synthetic fixed source tree",
      "backend": "compiler",
      "configuration": "Synthetic config and toolchain",
      "os": "linux",
      "osVersion": "Ubuntu 24.04",
      "architecture": "x86-64",
      "direction": "min"
    },
    "samples": [48, 49, 50],
    "measuredAt": "2026-12-28T18:00:00Z"
  }
]
```

## Energy and total cost

Define active and inactive days, time per operating mode, electricity rate in cents per kWh, and measured AC or estimated AC/DC power for each modeled mode. Sum mode watt-hours for each schedule and convert to kWh. Multiply by the days of that schedule and the rate to obtain annual cost. The monthly value is one twelfth of the annual schedule. DC estimates divide the lower watts by upper efficiency and upper watts by lower efficiency. An AC wall reading already includes the power conversion. A whole-workstation reading already includes peripherals, while a system-only reading can include separately entered monitor and peripheral ranges. TDP, PSU wattage and a component power envelope never supply wall draw. Unmodeled hours and missing mode measurements remain visible.

The forward ownership model sums acquisition, shipping, tax, upgrades, expected maintenance, replacements and projected electricity and subtracts expected resale. Signed-in owners can copy known purchase facts as inputs and can reuse saved profiles. Historical costs add recorded prior spending to the forward projection for context. Recurring costs extrapolate a flat annual schedule and tariff across the entered period and round currency to integer cents after calculation. Unknown required inputs leave the applicable total unknown. Break-even requires comparable scope and schedules and uses the range of positive annual running savings against the difference in upfront acquisition and upgrade costs. The range excludes resale timing, inflation and financing. When the savings range includes no savings, there is no reliable payback estimate.

## Storage and rollout

Migration `0005_performance_ownership.sql` adds benchmark manifests, aggregate rows and import history, plus owner systems, inventory links, benchmark measurements, energy profiles and ownership scenarios. Same-owner foreign keys link inventory, systems, measurements and optional saved builds. The system-to-build relation clears just its build ID on deletion and preserves the owner identity. Keep that column-scoped action when changing the generated migration. Deleting a system clears its inventory links and measurements. Owner reads and writes require the immutable GitHub owner and a PostgreSQL session and return private/no-store responses. System updates use revision checks. The optimizer holds owner inputs and evidence in tab memory.

In local PGlite, the first import occupied 180,224 bytes including all three public relations and their indexes. Reimport stored 16 aggregate rows and two import audit records. The public asset is 27,278 bytes uncompressed. A warmed lookup by component took 0.68 ms median and 0.96 ms p95 across 30 local queries on an i7-10750H with Node 24. The first streamed archive import ran in 7.83 seconds. Twelve warm runs on the 131-part rendering pool measured 532 ms median and 560 ms p95 with the pilot and 551 ms median and 655 ms p95 without it. Bounded search explores different paths when using evidence, and the timings describe this machine and scenario. Hosted database, network and browser measurements can differ.

Apply the migration administratively. Preserve the Phase 7 grant list. Finish the reader and owner grants using the actual restricted role names in your environment.

```sql
GRANT SELECT ON benchmark_aggregate TO rigpilot_catalog_reader;
GRANT SELECT, INSERT, UPDATE, DELETE ON owner_system TO rigpilot_private_runtime;
GRANT SELECT, INSERT, DELETE ON owner_system_inventory TO rigpilot_private_runtime;
GRANT SELECT, INSERT ON personal_benchmark TO rigpilot_private_runtime;
GRANT SELECT, INSERT, UPDATE ON owner_energy, owner_ownership TO rigpilot_private_runtime;
```

Confirm grants and role isolation in a disposable environment before using any personal data. Production was independently observed serving its healthy, credential-free Phase 7 deployment with owner sign-in disabled. Migrations, role behavior, OAuth session handling, and private persistence can be tested locally. Hosted schema, grants, OAuth, exact owner authorization, canonical catalog import, SerpApi Free, saved builds, inventory, purchases and watches require production verification. [Private tracking grants](private-tracking.md) · [Neon catalog setup](hardware-catalog.md) · [Retailer controls](retailer-search.md)

## Phase 9 production checklist

1. Keep the deployment on Free. Confirm usage, quotas, preview credentials, production function scoping and backups. Stage schema and catalog changes in a disposable environment and record rollback and restore steps before rollout.
2. Apply the reviewed migrations through 0005 with an administrative connection. Use separate least-privilege catalog and private runtime roles. Verify migration state and anonymous and authenticated permissions with synthetic records.
3. Verify the pinned canonical catalog licenses and IDs, optionally import the pinned CC0 aggregate pack, and compare local and hosted counts, storage and timings.
4. Configure production GitHub OAuth and the immutable owner ID. Verify correct account, wrong account, session revocation, expired session, protected APIs, and preview anonymity before providing personal records.
5. Verify saved build revisions, inventory allocations, purchase ledger, watch and alert behavior, benchmark privacy, and a complete energy scenario. Check accessibility, narrow layouts, themes, service outages and recovery.
6. Enable live search only after owner approval and verification of eligible SerpApi Free terms, shared quota reservation, retention settings, and kill switches. Confirm provider timeouts, logs, and stop conditions. Keep paid overages and cloud inference disabled.
