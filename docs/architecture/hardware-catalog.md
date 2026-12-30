# Hardware catalog operations

## Data and license

The catalog uses BuildCores OpenDB revision [7ce5f4628daed5f9c3cc0c6c8ea6fe63a0b5b012](https://github.com/buildcores/buildcores-open-db/tree/7ce5f4628daed5f9c3cc0c6c8ea6fe63a0b5b012), retrieved December 28, 2026 UTC. The checkout contains JSON records under `open-db/<Category>/<UUID>.json` and category schemas under `schemas/`. The [manifest](../../data/catalog/manifest.json) records the approved paths and digests of the license and notice at the pin.

The upstream notice covers the dataset to the extent that its rights holders can license it. [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) permits copying, adapting, storing, and displaying covered data for noncommercial purposes. Credit BuildCores, retain notices, identify the revision and changes, and distribute the adapted data under the same license. The source code and the catalog data are separate. Product images, logos, manuals, marketing copy, retailer listing data, and pricing are excluded. Manufacturer links remain references. The [upstream notice](../../public/catalog-data/UPSTREAM-NOTICE.md) and [license text](../../public/catalog-data/LICENSE.txt) accompany the [downloadable normalized discovery catalog](../../public/catalog-data/discovery.json). Review permissions before any commercial or affiliate use.

“Source-verified” means OpenDB supplies a manual review timestamp. It does not mean RigPilot independently verified every field. An external record without that stamp is labeled unverified. Browser-owned entries are user-entered, and the separate demo fixtures are fictional. Empty optional facts stay unknown. The reader shows the original record, retrieval date, and source review date when available.

## Covered specifications

| Category      | Normalized when provided                                                                                                                     |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Processor     | Socket, architecture, cores, threads, clocks, TDP, integrated graphics, supported memory, release year                                       |
| Graphics card | Board and GPU makers, chipset, VRAM, board power, dimensions, slot width, PCIe, connectors, outputs, declared CUDA and simultaneous displays |
| Motherboard   | Socket, chipset, form factor, RAM generation, slots and capacity, memory speeds, M.2/SATA/PCIe, networking, USB and recorded BIOS details    |
| Memory        | Generation, kit size, module count, speed, module form factor, latency, voltage and profiles                                                 |
| Storage       | SSD/HDD, decimal capacity, protocol, interface, physical form and RPM                                                                        |
| Power supply  | Wattage, form factor, efficiency label, modularity, length and connectors                                                                    |
| Case          | Form factor, supported motherboards and PSU sizes, GPU/PSU/cooler clearance, dimensions and USB ports                                        |
| CPU cooler    | Mounting sockets, height, radiator size, liquid/air, fans and fan size                                                                       |

Display counts are never derived from physical ports. GPU CUDA support requires its own source field. A motherboard memory generation or form factor is used only when explicitly recorded. Model numbers come from upstream MPN fields and can include regional variants or conflicting aliases. The data is a sample taken at a fixed point in time. Pin and review a new revision to refresh it.

## Import workflow

The administrative commands use Node 24 and npm. Download the official Git objects outside the source tree or into the ignored local directory. The checkout does not need a populated working tree.

```sh
git init .rigpilot/opendb
git -C .rigpilot/opendb fetch --depth=1 https://github.com/buildcores/buildcores-open-db.git 7ce5f4628daed5f9c3cc0c6c8ea6fe63a0b5b012
npm run catalog:dry-run
npm run db:local
npm run catalog:import -- --local
npm run catalog:stats -- --local
```

Use `--source /path/to/checkout` for an existing checkout. The loader reads files from the pinned commit in Git, checks the license and notice digests, and processes one record at a time. Writes and issue reporting are batched. For a dry run, the `imported` count is the number eligible on an empty target. To reproduce discovery, run `npm run catalog:dry-run -- --selection data/catalog/discovery-selection.json --snapshot public/catalog-data/discovery.json` and format the resulting JSON. The pinned Phase 2 sample and Phase 6 optimizer seed remain available to existing callers. Keep missing/invalid source fields separate from product facts. New datasets require a reviewed adapter or manifest update.

The stable ID is `opendb-<upstream UUID>`. A run deduplicates repeated IDs and identical normalized products with matching model numbers, without conflating different named variants. Malformed records are quarantined by pinned source path and reason. Incomplete records remain searchable with omissions recorded. Import history records accepted, updated, unchanged, duplicate, rejected and incomplete counts. One transaction and a transaction-level advisory lock protect each write run. Database errors roll back the batch set. A failed run is recorded separately and can be rerun. A killed process can leave a history row marked running. A rerun is safe after the database releases its transaction lock.

## PostgreSQL and recovery

The first SQL migration establishes the Phase 1 tables. The second extends the catalog with source columns, normalized search columns, integrity checks, indexes, dataset revisions, import history and quarantine rows. Existing retailer offer, price observation, saved build and provider usage tables remain available. Valid Phase 1 catalog rows retain their IDs and are excluded from the pinned external view until explicitly imported with provenance.

Use `npm run db:generate -- --name <change>` to create a migration. Review SQL and apply it to a local database or disposable Neon branch first. `npm run db:migrate` applies committed migrations using `DATABASE_ADMIN_URL`. Keep a pre-migration branch or backup and record its timestamp. For recovery, switch the app to the bundled sample or repoint its read connection to the known-good branch, then roll forward with a corrective migration. Restore or rebuild a disposable branch and run migrations and the pinned import there before changing the production connection. Avoid running a schema reset against a live database. Phase 1 shipped no migrations. If you manually provisioned that schema, apply both migrations to a clean database and migrate any existing data only after reviewing schema and constraints.

The local CLI uses an embedded PostgreSQL installation stored under `.rigpilot/catalog-pg`. It allows credential-free migrations, imports, and storage measurements. The web database provider uses Drizzle with the Neon HTTP driver. The bundled discovery catalog requires no database connection, even if PostgreSQL is temporarily unavailable.

## Neon and Netlify Free setup

1. Create a **Free** Neon project with no paid features. Keep autosuspend enabled. Use a development branch first and copy its owner connection string to `DATABASE_ADMIN_URL` in an ignored `.env.local` or a trusted administrative shell.
2. Run `npm run db:migrate`, `npm run catalog:dry-run`, `npm run catalog:import`, and `npm run catalog:stats`. Confirm counts against the [full catalog report](../archive/phase-6/catalog-readiness.md). Repeat the import against a disposable database to verify the pinned records are unchanged.
3. In the Neon console, create a separate login role with a generated password, no owner memberships, and a reader-only grant. In the SQL editor, grant that role `CONNECT` on the database, `USAGE` on schema `public`, and `SELECT` on `public.catalog_components` only. Configure a short statement timeout on the reader. Verify that it can query the catalog and has no writes or access to private tables.
4. For a local app connected to Neon, set `CATALOG_BACKEND=postgres` and `DATABASE_URL` to the reader role’s Neon PostgreSQL connection string. For Netlify, set these variables in the production Functions environment using the same reader role. Keep `DATABASE_ADMIN_URL` out of Netlify. The bundled discovery catalog, selected by the existing `CATALOG_BACKEND=sample` setting, is the default zero-database mode. The Hardware Catalog exposes fictional records only through its demo link. Keep previews free of database credentials.
5. Open `/catalog` and inspect a part’s source. Confirm that switching to demo fixtures still works when the reader is disabled. Confirm the existing `/api/health` endpoint, which reports the app’s demonstration mode and does not query the database.

At review time Neon Free included 1 GB of PostgreSQL storage, 100 CU-hours and 5 GB of public transfer per project per month, with five-minute autosuspend. Exhausted compute or transfer limits can suspend service. The local trial used about 160 KiB for catalog rows and indexes, and 272 KiB across all four catalog tables after two imports. Check observed PostgreSQL sizes before expanding. Public sample mode avoids database compute entirely. [Neon Free plan limits](https://neon.com/docs/introduction/plans)

See the [Phase 10 catalog guide](catalog-modernization.md) for identity, search, validation, images and current measurement scope.

The current public catalog contains 634 primary parts, plus a separate six-product accessory registry. See the [enrichment and image rules](hardware-intelligence.md).

## Phase 3 expansion review

The pinned Git tree contains 26,466 JSON files across the eight supported category paths. A stratified dry run selected 12 evenly spaced filenames per category. All 96 passed normalization, with 77 marked incomplete and no detected duplicates in that sample. This evaluates record shape and missing data. It does not establish product-level accuracy or complete eligibility of the upstream dataset.

The catalog remains at 24 imported records. No expanded dataset was written to PostgreSQL or deployed. The local 24-row database used 272 KiB for its four catalog tables and indexes, including two import reports. In a 25-run warmed local filtered GPU query, latency was 3.62 ms median and 4.80 ms at the 95th percentile. These measurements exclude Neon network, runtime and autosuspend costs.

Before expanding, review and approve a bounded set of around 100 desktop components spanning current and older sockets and a range of budgets. Prioritize explicit marketplace-match evidence such as manufacturer part numbers, capacities, board variants, verified desktop packaging, and complete GPU details. Dry-run and inspect rejects and duplicates, measure actual relation size and query plans on a free development branch, and compare usage to Neon Free limits. Expand in reviewed batches. Add trigram indexing or keyset pagination only when the measured workload warrants it.

Phase 4 adds optional normalized memory fields and a bounded, reviewed selection workflow. See the [compatibility catalog expansion guide](hardware-compatibility.md#catalog-expansion) for the later targeted 94-record pilot and administrator commands.

Explicit builder pickers use category-specific tables. See [layout, image and picker rules](streamlined-builder.md#component-selection-and-editing).

Real-hardware browsing and builder pickers group supported families before pagination. Processor tiers keep desktop and mobile separate. RAM lines keep the memory generation, form factor and ECC class separate. Storage lines distinguish hard drives from solid-state drives. Selected board and PSU series group only when their names identify a known line. Search and filters still match exact SKUs, and each variant keeps its own specifications, compatibility, offers and image. The default relevance view prefers a pictured SKU within a matching family when one is available. Switching to another SKU shows its approved product photo when available. Otherwise, the listing uses a visibly labeled reference photograph selected from its hardware type and recorded specifications.

The bundled catalog determines the known variant identities for the optional PostgreSQL reader. Products outside that index still appear as individual listings. The catalog reports SKU counts and listing counts separately when both are available.
