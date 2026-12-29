# Hardware compatibility

RigPilot evaluates the same browser-local draft in the Manual Builder, Compatibility Checker and catalog filters. The engine also runs in Node using the same rules and evidence. It has no React, database, authentication, pricing, shopping, or model dependency. The browser keeps the draft and compatibility settings under separate versioned local storage keys. The build brief can be applied to the draft from the Requirements form.

## Engine contract

Use `createCompatibilityEngine(bundle)` to evaluate with a particular reviewed bundle. The default `compatibilityEngine` supplies the bundled version. Call `evaluate({ draft, requirements, options, userEvidence, evidenceVersion })` for full or partial builds. Use `evaluateCandidate(context, part, replaceId?)` for candidate checks. Draft entries retain the selected component snapshot, quantity and lock. A replacement by ID preserves quantity. Single-part categories use the existing draft substitution rules.

The report exposes ordered rule IDs and versions, category, status, severity, factual or estimated basis, affected IDs, relevant specifications, supporting evidence, missing evidence and a resolution. Mandatory findings can block completion. A verified check passed its applicable rule with reviewed facts. The overall status prioritizes incompatible, mandatory unresolved, warnings, then verified. Optional missing information remains visible. A report can be complete with a non-blocking warning. Provisional matches based on fixtures or user evidence remain blocking when mandatory. Incompatibilities from user-entered data apply to the values entered and are visibly attributed. The checker also exposes not-applicable findings on request.

The optimizer can prune candidates on `hardConstraints: "conflict"`, retain `"unresolved"` candidates as conditional and accept `"pass"` for the evaluated context. The candidate badge scopes its result to applicable findings linked to that part. It requires at least three applicable verified checks before reporting a verified candidate. The full report remains the final constraint check. Price and performance objectives can be evaluated independently after checking hard constraints.

## Evidence

`data/compatibility/v1.json` contains versioned, reviewed records keyed by a catalog ID or an exact controller, peripheral, or adapter identifier. Records can be scoped to a related component and product revision. The engine distinguishes official product facts, upstream catalog facts, demonstrations and user submissions. It retains differing values in the report and requests reconciliation. For example, the pinned Ryzen 5 7600 record and AMD disagree about boxed cooler inclusion. Check the packaging for the purchased SKU. Processor model, matching socket, chipset family, BIOS version, board revision and firmware support are independent facts. Firmware comparisons use an explicit manufacturer version sequence for the applicable board. Opaque versions outside the sequence remain unresolved. Numeric kernel and driver comparison accepts documented numeric versions.

Sources include AMD's boxed Ryzen 5 7600 and DIMM population limits, MSI's MAG B650 Tomahawk WiFi and RTX 5070 Ventus 2X OC, NVIDIA's compute capability and model-specific drivers, Kingston's kit, Samsung's storage form factor, Wacom's DTC141 and converter, Microsoft's Windows 11 platform requirements, and the Linux Wireless project's AX210 controller documentation. Each evidence record links to its original source. Data reuse is limited to the original hardware facts and attributed licensed catalog data. Exact BIOS support-list entries, controller inventories, port modes, and assembly clearance evidence are sparse.

The Compatibility Checker accepts the following JSON through **Edit structured requirements and user evidence**. Replace example component IDs with the IDs shown under technical details. User-entered records require their own provenance and are forced to user status. Fields and limits are defined in `context.ts` and `evidence.ts`.

```json
{
  "options": {
    "bios": "V2",
    "boardRevision": "1.1",
    "os": {
      "family": "linux",
      "distribution": "Ubuntu",
      "kernel": "6.8",
      "driver": "575.57"
    },
    "peripherals": [{ "deviceId": "wacom-one-14-dtc141" }],
    "powerAssumptions": { "auxiliaryWatts": 35, "peakAllowanceWatts": 100 }
  },
  "userEvidence": [
    {
      "id": "my-board-bios",
      "subjectId": "my-board",
      "relatedId": "my-cpu",
      "manufacturer": "Manufacturer",
      "retrievedAt": "2026-12-27T00:00:00Z",
      "license": "User-recorded facts",
      "facts": {
        "cpuSupport": {
          "supported": true,
          "minBios": "V2",
          "biosOrder": ["V1", "V2", "V10"]
        }
      }
    }
  ]
}
```

## Rule coverage matrix

| Category                  | Implemented                                                                                                                                                | Conditional and deferred cases                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Processor and motherboard | Socket, exact CPU support, chipset, generation, integrated graphics                                                                                        | The exact product and packaging matter. A matching socket alone gives no boot assurance.                                        |
| Firmware                  | Manufacturer version ordering, installed BIOS and flashback guidance                                                                                       | Unknown version or ordering leaves the result unresolved.                                                                       |
| Memory                    | DDR by CPU and board, slot and capacity totals, DIMM format, ECC and buffering, voltage, JEDEC, XMP/EXPO, channels, mixed kits and population downclocking | Rank-specific limits, tuned settings and actual installed slot placement require additional evidence.                           |
| Graphics                  | Basic card length, height, width and slot thickness                                                                                                        | Side panel, power cable bend clearance and mounting orientation need model-specific evidence.                                   |
| Storage                   | Quantity, protocol, M.2 length/key, boot path, bays, per-port dependencies and shared port assignment                                                      | Combined M.2 and add-in card lane choices remain conditional when sharing is documented and joint placement is unresolved.      |
| Expansion                 | Physical and electrical lane assignment, CPU versus chipset, shared groups, obstruction, bifurcation evidence and negotiated speed warnings                | Add-in classes are modeled as typed requirements. Secondary GPU, USB and Thunderbolt add-in behavior require exact evidence.    |
| Power                     | PSU rating, component loads, peak uncertainty, GPU recommendation, cable types and power targets                                                           | Estimates depend on entered allowances. PSU transient data and actual wall draw are outside this phase.                         |
| Physical fit              | Motherboard and PSU form factors, drive cage effects, PSU length, case USB headers and volume                                                              | Full simultaneous mechanical clearances require board, case and configuration evidence.                                         |
| Cooling                   | Socket, mount kit, included cooler, air clearance, radiators, fans and CPU support recommendations                                                         | Cooler performance, noise and temperature forecasts are deferred.                                                               |
| Operating system and CUDA | OS architecture, Windows 11 firmware prerequisites, graphics and exact-controller support, CUDA compute/toolkit/driver and a separate VRAM floor           | The bundle covers selected devices and versions. Distribution support, GPU workloads and model fit require further evidence.    |
| Displays and peripherals  | Physical ports, per-mode assignment, active-display limits, hybrid prerequisites, data and power paths, Wacom One 14 and documented converters             | Shared video bandwidth, MST and docks require explicit evidence. No automatic USB-C video, hybrid display or adapter inference. |
| User requirements         | Core parts, mandatory and preferred targets, RAM/storage/VRAM, networking, power and case limits                                                           | Costs are a separate planning calculation.                                                                                      |

RAM totals multiply kit capacity and module count independently. Two 2×16 GiB kits contribute four DIMMs and 64 GiB. The engine checks the documented CPU limit for that population and warns about lower operating speed when warranted.

Storage and display rules use finite resource assignment. The smallest candidate sets are visited first, stable ties follow request order, and a search stops after 4,096 attempted choices. Missing port attributes create conditional choices. A cutoff, or an assignment achievable only through conditional choices, returns unresolved. Display rules count a pen display as another simultaneous display. A separate HDMI converter route consumes HDMI video, USB data and external power. A native single-cable Wacom One 14 path needs documented video and data and at least the specified USB-C power. Check integrated outputs only where the selected CPU and board support them. Combined sources also require reviewed hybrid, BIOS and OS driver evidence.

Documented sustained and peak loads are totaled separately. Missing contributions remain visible. CPU TDP is excluded as a proxy for maximum demand. An optional auxiliary budget and peak allowance provide planning scenarios, with headroom calculated as rated watts minus the estimated sustained load. Headroom never proves transient or connector safety. Connector types and counts are a separate check.

## Manufacturer enrichment

The [Phase 11 evidence layer](hardware-intelligence.md) adds reviewed exact pair, firmware, GPU, mechanical, and accessory facts. Phase 11 keeps the Phase 4 snapshots and their documented data gaps available for reproducibility.

## Catalog expansion

The public sample remains 24 components. OpenDB remains pinned to the Phase 2 revision and license. Phase 4 normalizes explicit CPU memory limits/channels and ECC, motherboard ECC, and kit buffering, ECC and height into optional JSONB fields. Existing snapshots and database rows continue to validate. Reload or reimport parts to pick up newly normalized catalog facts. Existing migrations cover the storage.

A bounded pilot originally selected 96 source rows and excluded two rejected records. The committed 94-record selection preserves the accepted rows for reproducibility. Of those, 72 lacked at least one displayed specification. The accepted source selection includes AM4, AM5, LGA1700, LGA1851, DDR4/DDR5, Radeon, GeForce and Arc. Expanding the public sample would add many records with unresolved compatibility evidence. Administrators can review and import a pinned selection of up to 500 records. The CLI validates the revision and paths and verifies the upstream license and notice.

```sh
npm run catalog:dry-run -- --source .rigpilot/opendb --selection data/buildcores/pilot-selection.json --snapshot /tmp/rigpilot-pilot.json
node --import tsx scripts/catalog/benchmark-compatibility.ts /tmp/rigpilot-pilot.json
npm run catalog:import -- --local --source .rigpilot/opendb --selection data/buildcores/pilot-selection.json
```

Review dry-run issues, sources, and database stats on a local or disposable database. The production import is administrative and uses the same selection after review. Catalog compatibility filters apply to one result page. They leave broader pagination and catalog search available.

## Phase 9 platform coverage

The reviewed Micro-ATX cohort adds physical video outputs for MSI B550M PRO-VDH, ASRock B650M Pro RS, MSI PRO B760M-A WIFI DDR4 and ASRock B760M Pro RS DDR5. Exact CPU support records include Ryzen 5 7600 on the ASRock B650M board and Core i5-12500 on the ASRock B760M board. Check the installed firmware and exact socket and board SKU. The records do not establish hybrid display, display modes on an unlisted processor, or five simultaneous outputs. See the manufacturer links on each finding.

## Adding and testing rules

Add a stable rule ID in the appropriate category module, register it, and cover verified, conflict and missing-evidence outcomes where relevant. Prefer facts scoped to exact component or related component IDs. Record units, provenance, review date and restrictions. Update the coverage matrix and evidence version whenever applicability or facts change. A rule change that can affect existing verdicts should increment the rule version. Historical fixtures must remain distinguishable from reviewed data.

Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:e2e`. The benchmark warms the engine and reports the median and 95th percentile for 2,000 runs. Its eight-category draft uses reviewed sample parts alongside quantity, CUDA, Linux and display constraints. The timing includes context validation and rule evaluation. Search timings use the in-memory catalog and exclude HTTP, rendering and PostgreSQL.

Phase 5 can map natural language to a validated, editable build brief with quoted user evidence and explicit uncertainties. It can run without a provider and allow owner-only inference later behind the existing authorization and quota boundaries. Requirements from any adapter go through Zod and user review before they affect hardware decisions. Phase 6 can consume the deterministic engine without any model or retailer calls.
