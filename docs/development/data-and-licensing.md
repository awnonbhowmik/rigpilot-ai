# Data and licensing

| Location                                      | Purpose                                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `data/catalog`                                | Pinned OpenDB source manifest, license and notice digests, and reviewed subset selections. |
| `public/catalog-data/discovery.json`          | Normalized 634-part credential-free real catalog and source for public discovery.          |
| `public/catalog-data/optimizer.json`          | Reviewed 131-part bounded optimizer seed.                                                  |
| `public/catalog-data/sample.json`             | Original 24-part catalog sample and optimizer recovery pool.                               |
| `data/compatibility`                          | Versioned rules evidence and exact manufacturer facts, separate from OpenDB.               |
| `data/hardware`                               | Accessory models, planning cohorts and exact reviewed-photo metadata.                      |
| `data/benchmarks` and `public/benchmark-data` | Pinned benchmark source metadata and published CC0 aggregates.                             |

The source-to-snapshot pipeline uses `npm run catalog:dry-run` with a pinned checkout, an approved selection in `data/catalog`, and an optional `--snapshot` output. Distribute the [notice](../../public/catalog-data/UPSTREAM-NOTICE.md) and [CC BY-NC-SA 4.0 license](../../public/catalog-data/LICENSE.txt) with the normalized OpenDB data. A commissioned or full catalog import is an administrative operation. See the [catalog guide](../architecture/hardware-catalog.md).

Product photographs have their own license and exact hardware IDs. Each [manifest entry](../../data/hardware/images-v1.json) records creator, source, license, dimensions and alternative text. The local originals and 96 px thumbnails are under [hardware-images](../../public/hardware-images/). Review permissions per photo before redistribution. Legacy photo URLs redirect to the new local files, and existing stored asset paths remain valid.

The public benchmark archive tracks test protocol and hardware variant. Treat user measurements and saved workspace records as private and owner-scoped. Source provenance never replaces compatibility checks.
