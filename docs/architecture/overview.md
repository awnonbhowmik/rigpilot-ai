# Architecture

RigPilot runs as one Next.js application. App Router Server Components render the dashboard and demonstration views, plus a read-only hardware catalog. Client Components handle workspace search, theme, local forms, the budget chart, and retailer preferences. `/api/health` exposes application health. The root redirects to the dashboard.

- `src/schemas` defines Zod contracts and `src/types` derives types from them.
- `src/lib` owns provider interfaces, shipping constraints, money, validation, and PostgreSQL connection definitions.
- `src/config` holds retailer defaults and clearly labeled demonstration fixtures.
- `src/components` holds the application shell and shared UI primitives. User-facing features and feature-specific models live under `src/features`.
- `tests` separates unit, integration, and browser verification.

Feature hooks live with the code that uses them. The [repository guide](../development/repository-structure.md) maps source, styles, scripts and data.

See the [catalog operations guide](hardware-catalog.md) for source provenance, data licensing, migrations, and database configuration.

## Data and authority

Store specs, benchmarks, and offers as independent records keyed to a component ID. Keep original references, retrieval times, optional expiration, and provider IDs. A missing specification remains unknown. Inspect the version and freshness of any source before considering its evidence sufficient for a deterministic check.

Validate provider data before use. AI can interpret workload descriptions and explain an already evaluated build. Keep budget, tax, shipping, specifications, benchmarks, stock status, and compatibility outside the model’s authority. Structured outputs still require schema validation.

Price calculations use integer USD cents. A complete total requires known shipping and an explicitly calculated estimate of tax. Delivery claims are contextual to ZIP, seller, membership, and condition. Unknown shipping is excluded by a free-delivery or maximum-shipping requirement.

## Compatibility and optimization

The compatibility interface models verified, incompatible, warning, and insufficient-information outcomes. Plan independent rules for CPU socket, chipset, BIOS, memory generation, capacity and slots, motherboard and case dimensions, GPU length and thickness, cooler height, PSU connectors and headroom, PCIe and M.2 expansion, Linux, CUDA, concurrent displays, USB-C DisplayPort Alt Mode, and external-device connectivity.

The Build Optimizer takes confirmed requirements, validated parts, benchmark records and retailer offers. It preserves the draft's locked and owned hardware. A bounded browser worker checks Phase 4 compatibility, evaluates purchases, and ranks comparable objectives. The UI exposes verified eligibility, provisional findings, rejected constraints, and the limits of the search. The [optimizer architecture](build-optimization.md) describes the model and handoff.

The [private tracking workspace](private-tracking.md) stores owner record revisions, inventory allocations, purchase adjustments, watch preferences, price observations, and alerts in PostgreSQL. Owner views use durable records and explicit checks. Public views use labeled demonstrations.

The [performance and ownership workspace](performance-ownership.md) separates the reviewed public benchmark dataset from owner measurements and energy assumptions. It provides test-specific comparisons, existing-system profiles, and costs derived from entered operating schedules and purchase facts.
