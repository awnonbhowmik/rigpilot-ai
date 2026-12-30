# Data and licensing

| Location                                      | Purpose                                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `data/catalog`                                | Pinned OpenDB source manifest, license and notice digests, and reviewed subset selections. |
| `public/catalog-data/discovery.json`          | Normalized 634-part credential-free real catalog and source for public discovery.          |
| `public/catalog-data/optimizer.json`          | Reviewed 131-part bounded optimizer seed.                                                  |
| `public/catalog-data/sample.json`             | Original 24-part catalog sample and optimizer recovery pool.                               |
| `data/compatibility`                          | Versioned rules evidence and exact manufacturer facts, separate from OpenDB.               |
| `data/hardware`                               | Accessory models, planning cohorts, generated visual IDs and visual provenance.            |
| `data/benchmarks` and `public/benchmark-data` | Pinned benchmark source metadata and published CC0 aggregates.                             |

The source-to-snapshot pipeline uses `npm run catalog:dry-run` with a pinned checkout, an approved selection in `data/catalog`, and an optional `--snapshot` output. Distribute the [notice](../../public/catalog-data/UPSTREAM-NOTICE.md) and [CC BY-NC-SA 4.0 license](../../public/catalog-data/LICENSE.txt) with the normalized OpenDB data. A commissioned or full catalog import is an administrative operation. See the [catalog guide](../architecture/hardware-catalog.md).

The public benchmark archive tracks test protocol and hardware variant. Treat user measurements and saved workspace records as private and owner-scoped. Source provenance never replaces compatibility checks.

## Catalog illustrations

The catalog publishes original images for the bundled component variants and accessories. Each image is matched to a catalog ID. The site labels the images as 3D or AI illustrations. Use technical specifications and reviewed evidence for fit, clearance, connectors and purchasing decisions. Original SVG figures cover database-only parts, user-entered parts, demo fixtures, and failed image loads.

Most illustrations are generated locally in Blender from the hardware kind, available dimensions, model and published attributes in the bundled catalog. The generator uses simplified geometry. The [AI manifest](../../data/hardware/generated-visuals-v1.json) records the small set of ImageGen assets with their model IDs, prompts, and product information sources. The rendering process uses no third-party photos. OpenDB data retains its existing attribution and license.

### Refresh the render set

From the repository root, use Blender 4.5 LTS to render the merged component and accessory input. Use Node and npm from the project's toolchain to package the WebP images.

```bash
jq -s 'add' public/catalog-data/discovery.json data/hardware/accessories-v1.json > /tmp/rigpilot-render-input.json
blender --background --factory-startup --threads 4 --python-exit-code 1 \
  --python scripts/assets/hardware/render.py -- /tmp/rigpilot-render-input.json /tmp/rigpilot-renders
npm run assets:pack-renders -- /tmp/rigpilot-renders
npm run audit:images
```

Use a fresh output directory for a full refresh. To split the render across workers, pass `--shard` with a zero-based worker index and `--shards` with the total worker count. The audit checks the existence, dimensions, coverage and byte uniqueness of the full-size images and thumbnails. Add `-- --missing` to print uncovered bundled model IDs.
