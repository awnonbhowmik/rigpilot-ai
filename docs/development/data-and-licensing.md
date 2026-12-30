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

## Visual coverage and imports

The visual resolver selects an exact reviewed product image first. A reviewed AI illustration can cover a specific model between the exact and reference photo tiers. The catalog labels generated illustrations and links to the manufacturer specifications used to create them. Original SVG figures cover every supported component and accessory and act as the fallback for a missing or broken image. Demo items use labeled demo illustrations. The credit page links every redistributed photo to its creator, source and license.

Store exact product images and thumbnails in `public/hardware-images`. The exact and reference manifests live separately in `data/hardware`. Keep each exact identity, observed model evidence, creator credit, rights, review date, dimensions, descriptive alternative text, and adaptation record. Administratively approved manufacturer renders and owner-provided imagery can use the same manifest when their rights permit public distribution. Private uploads are outside this workflow.

Record each AI illustration in the [generated visual manifest](../../data/hardware/generated-visuals-v1.json) with its exact catalog ID, manufacturer source, generator, prompt, review date, and local asset paths. Base the illustration on published product characteristics, using an original composition. Review the visible characteristics before adding the asset. Use validated specifications and evidence for fit, connectors, clearances, and other compatibility decisions.

For an approved local photo, run `npm run assets:import-photo -- /path/to/reviewed-imports.json`. Each entry supplies `id`, `name` for the output slug, `input` for a local file, `alt`, `source`, `sourceTitle`, `license`, `credit`, and `reviewedAt`. A reviewed crop can provide `left`, `top`, `width`, and `height`. An optional `origin` classifies a manufacturer render or owner-provided image. The importer produces a WebP up to 720 px and a thumbnail up to 96 px. Run `npm run audit:images` to verify identity, files and complete visual coverage. Add `-- --missing` for the exact-photo backlog.
