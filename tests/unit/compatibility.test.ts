import { describe, expect, it } from "vitest";
import { componentSchema } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import type { Draft } from "@/features/catalog/model/draft";
import {
  compatibilityEngine,
  createCompatibilityEngine,
} from "@/features/compatibility/model/engine";
import {
  bundledEvidence,
  type Evidence,
  type Facts,
} from "@/features/compatibility/model/evidence";
import { detailedResultSchema } from "@/features/compatibility/model/result";
import type { CompatibilityContext } from "@/features/compatibility/model/context";
import {
  matchesCompatibility,
  replacements,
} from "@/features/compatibility/model/recommendations";
import { defaultRetailerPreferences } from "@/config/retailers";
import { createOptimizationEngine } from "@/features/optimizer/model/engine";
import { retailerResultSchema } from "@/schemas/retailer";
import sample from "../../public/catalog-data/sample.json";

const now = "2026-12-27T00:00:00Z";
const source = {
  mode: "external",
  provider: "synthetic-test",
  reference: "fixture",
  retrievedAt: now,
  verifiedAt: now,
};
function part(kind: Component["kind"], fields: Record<string, unknown> = {}) {
  return componentSchema.parse({
    id: kind,
    name: `Synthetic ${kind}`,
    kind,
    source: { ...source, reference: kind },
    ...fields,
  });
}
const cpu = part("cpu", {
  socket: "AM5",
  supportedMemory: ["DDR5"],
  integratedGraphics: false,
  thermalDesignWatts: 65,
});
const board = part("motherboard", {
  socket: "AM5",
  chipset: "Example B650",
  memorySlots: 4,
  memoryGeneration: "DDR5",
  maxMemoryGiB: 128,
  formFactor: "ATX",
  sataPorts: 4,
  m2Slots: 2,
  pcieSlots: 3,
  biosFlashback: true,
});
const memory = part("memory", {
  generation: "DDR5",
  capacityGiB: 32,
  moduleCount: 2,
  speedMtps: 6000,
  voltage: 1.1,
  formFactor: "UDIMM",
});
const gpu = part("gpu", {
  lengthMm: 260,
  slotsWide: 3,
  boardPowerWatts: 220,
  gpuManufacturer: "NVIDIA",
  cuda: true,
  memoryGiB: 12,
  pcieInterface: "PCIe 4.0 x16",
  dimensions: { widthMm: 55, heightMm: 120 },
  powerConnectors: ["1 × PCIe 8-pin"],
  maxDisplays: 4,
});
const psu = part("psu", {
  capacityWatts: 650,
  formFactor: "ATX",
  lengthMm: 140,
  connectors: [
    "1 × ATX 24-pin",
    "1 × EPS 8-pin",
    "1 × PCIe 6+2-pin",
    "4 × SATA",
  ],
});
const enclosure = part("case", {
  supportedMotherboardSizes: ["ATX"],
  maxGpuLengthMm: 300,
  maxGpuSlots: 4,
  maxCoolerHeightMm: 175,
  psuFormFactors: ["ATX"],
  maxPsuLengthMm: 170,
  dimensions: { widthMm: 200, heightMm: 400, lengthMm: 450 },
});
const cooler = part("cooling", { supportedSockets: ["AM5"], heightMm: 160 });
const nvme = part("storage", {
  interface: "NVMe",
  formFactor: "M.2-2280",
  capacityGB: 1000,
});
const sata = part("storage", {
  id: "sata",
  interface: "SATA",
  formFactor: "2.5-inch",
  capacityGB: 1000,
});
const m2sata = part("storage", {
  id: "m2sata",
  interface: "SATA",
  formFactor: "M.2-2280",
  capacityGB: 1000,
});
const items = (...parts: Component[]): Draft =>
  parts.map((part) => ({ part, quantity: 1, locked: false }));
const full = items(cpu, board, memory, gpu, psu, enclosure, cooler, nvme);
const sourceMode = { width: 1920, height: 1080, hz: 60 };
function evidence(
  subjectId: string,
  facts: Facts,
  relatedId?: string,
  extra: Partial<Evidence> = {},
): Evidence {
  return {
    id: `${subjectId}-${relatedId ?? "general"}`,
    subjectId,
    relatedId,
    manufacturer: "Synthetic hardware",
    url: "https://example.com/specifications",
    retrievedAt: now,
    reviewedAt: now,
    license: "Synthetic",
    status: "reviewed",
    facts,
    ...extra,
  };
}
const pcieSlots: NonNullable<Facts["expansionSlots"]> = [
  {
    id: "top",
    physicalLanes: 16,
    electricalLanes: 16,
    generation: 4,
    position: 1,
  },
  {
    id: "middle",
    physicalLanes: 4,
    electricalLanes: 4,
    generation: 3,
    position: 3,
  },
];
const ports: NonNullable<Facts["storagePorts"]> = [
  {
    id: "m2a",
    protocols: ["NVMe"],
    mount: "M.2",
    keys: ["M"],
    lengthsMm: [80],
    boot: true,
  },
  {
    id: "m2b",
    protocols: ["NVMe"],
    mount: "M.2",
    keys: ["M"],
    lengthsMm: [80],
    disables: ["sata1"],
  },
  { id: "sata1", protocols: ["SATA"], mount: "cabled" },
];
const core = [
  evidence("cpu", {
    cpuArchitecture: "x86-64",
    cpuGeneration: "Example 7000",
    memoryMaxGiB: 96,
    ecc: true,
    sustainedWatts: 60,
    peakWatts: 95,
    memoryLimits: [
      { maxModules: 2, mtps: 6000 },
      { maxModules: 4, mtps: 3600 },
    ],
    osSupport: [
      { family: "linux", distribution: "Ubuntu", state: "native" },
      { family: "windows", versions: ["11"], state: "unsupported" },
    ],
  }),
  evidence(
    "motherboard",
    {
      cpuSupport: {
        supported: true,
        chipset: "Example B650",
        generation: "Example 7000",
        minBios: "V2",
        biosOrder: ["V1", "V2", "V10"],
      },
    },
    "cpu",
  ),
  evidence("motherboard", {
    memoryFormFactors: ["UDIMM"],
    registered: false,
    ecc: false,
    channels: 2,
    storagePorts: ports,
    expansionSlots: pcieSlots,
    sustainedWatts: 30,
    peakWatts: 35,
    connectors: { ATX24: 1, EPS8: 1 },
    memoryVoltages: [1.1],
    controllers: [{ kind: "ethernet", model: "fixture-wired" }],
    usbHeaders: [],
    sharedStorageExpansion: [],
  }),
  evidence("memory", {
    ecc: false,
    registered: false,
    jedecMtps: 4800,
    dimmHeightMm: 35,
  }),
  evidence("gpu", {
    peakWatts: 260,
    psuRecommendationWatts: 550,
    gpuPcie: { lanes: 16, generation: 4 },
    cuda: {
      compute: 8.9,
      toolkits: ["12.8"],
      drivers: [{ toolkit: "12.8", family: "linux", minDriver: "570.26" }],
    },
    osSupport: [
      {
        family: "linux",
        distribution: "Ubuntu",
        minDriver: "570.26",
        state: "driver",
      },
    ],
    outputs: [
      { id: "hdmi", connection: "HDMI", modes: [sourceMode] },
      ...[1, 2, 3].map((i) => ({
        id: `dp${i}`,
        connection: "DP" as const,
        modes: [sourceMode],
      })),
    ],
  }),
  evidence("case", {
    gpuMaxWidthMm: 68,
    gpuMaxHeightMm: 145,
    frontUsbHeaders: [],
    rearExpansionSlots: 4,
    radiators: [
      {
        position: "front",
        sizesMm: [240],
        maxGpuLengthMm: 250,
        maxStackMm: 60,
      },
    ],
    bays: { twoPointFive: 3, threePointFive: 1 },
  }),
  evidence("cooling", {
    mountingKit: "included",
    coolerRamClearanceMm: 45,
    sustainedWatts: 4,
    peakWatts: 6,
    radiatorStackMm: 55,
  }),
  evidence("cooling", { boardClearance: true }, "motherboard"),
  evidence("cooling", { cpuCoolingSupported: true }, "cpu"),
  evidence("storage", { storageKey: "M", sustainedWatts: 5, peakWatts: 8 }),
  evidence("m2sata", { storageKey: "M" }),
];
const engine = createCompatibilityEngine({
  version: "unit-1",
  records: [...core, ...bundledEvidence.records],
});
function check(report: ReturnType<typeof engine.evaluate>, id: string) {
  const finding = report.checks.find((item) => item.rule === id);
  if (!finding) throw new Error(`Missing rule ${id}`);
  return finding;
}
function verdict(
  draft: Draft,
  id: string,
  options?: CompatibilityContext["options"],
) {
  return check(engine.evaluate({ draft, options }), id).status;
}

describe("deterministic compatibility checks", () => {
  it("checks socket, exact support list and manufacturer BIOS order", () => {
    expect(verdict(items(cpu, board), "cpu-socket")).toBe("verified");
    expect(
      verdict(
        items(cpu, part("motherboard", { socket: "LGA1700" })),
        "cpu-socket",
      ),
    ).toBe("incompatible");
    expect(verdict(items(cpu, board), "cpu-support")).toBe("verified");
    expect(verdict(items(cpu, board), "bios-version")).toBe(
      "insufficient-information",
    );
    expect(verdict(items(cpu, board), "bios-version", { bios: "V1" })).toBe(
      "incompatible",
    );
    expect(verdict(items(cpu, board), "bios-version", { bios: "V10" })).toBe(
      "verified",
    );
    expect(verdict(items(cpu, board), "bios-version", { bios: "V9" })).toBe(
      "insufficient-information",
    );
  });

  it("rejects a documented unsupported CPU generation and requires a board revision when evidence is scoped", () => {
    const unsupported = createCompatibilityEngine({
      version: "fixture",
      records: [
        evidence(
          "motherboard",
          {
            cpuSupport: { supported: false, generation: "Unknown generation" },
          },
          "cpu",
          { productRevision: "1.1" },
        ),
      ],
    });
    expect(
      check(unsupported.evaluate({ draft: items(cpu, board) }), "cpu-support")
        .status,
    ).toBe("insufficient-information");
    expect(
      check(
        unsupported.evaluate({
          draft: items(cpu, board),
          options: { boardRevision: "1.1" },
        }),
        "cpu-support",
      ).status,
    ).toBe("incompatible");
  });

  it("totals kit capacity and DIMMs, checks both DDR generations, capacity and downclocking", () => {
    const draft = items(cpu, board, memory);
    draft[2].quantity = 2;
    const report = engine.evaluate({ draft });
    expect(check(report, "memory-slots").specs).toEqual({
      modules: 4,
      slots: 4,
    });
    expect(check(report, "memory-capacity").specs.giB).toBe(64);
    expect(check(report, "memory-speed").status).toBe("warning");
    const limited: Draft = [
      {
        part: part("motherboard", {
          memoryGeneration: "DDR4",
          memorySlots: 2,
          maxMemoryGiB: 32,
        }),
        quantity: 1,
        locked: false,
      },
      ...draft.filter(({ part }) => part.kind !== "motherboard"),
    ];
    expect(verdict(limited, "memory-slots")).toBe("incompatible");
    expect(verdict(limited, "memory-generation")).toBe("incompatible");
    expect(verdict(limited, "memory-capacity")).toBe("incompatible");
    expect(
      verdict(
        items(cpu, part("memory", { generation: "DDR4" })),
        "cpu-memory-generation",
      ),
    ).toBe("incompatible");
    expect(
      verdict(
        items(memory, part("memory", { id: "other-kit", capacityGiB: 16 })),
        "memory-population",
      ),
    ).toBe("warning");
  });

  it("separates fit from unknown dimensions and checks GPU obstruction", () => {
    expect(verdict(items(gpu, enclosure), "gpu-clearance")).toBe("verified");
    expect(
      verdict(
        items(gpu, part("case", { maxGpuLengthMm: 240 })),
        "gpu-clearance",
      ),
    ).toBe("incompatible");
    expect(
      verdict(
        items(
          gpu,
          part("case", { supportedMotherboardSizes: ["mATX"] }),
          board,
        ),
        "motherboard-case",
      ),
    ).toBe("incompatible");
    expect(
      verdict(
        items(
          gpu,
          part("case", { id: "case-without-evidence", maxGpuLengthMm: 300 }),
        ),
        "gpu-cross-section",
      ),
    ).toBe("insufficient-information");
    expect(
      verdict(items(cpu, board, gpu), "expansion-topology", {
        expansion: [{ name: "NIC", lanes: 4 }],
      }),
    ).toBe("incompatible");
    expect(verdict(items(cpu, board, gpu), "expansion-topology")).toBe(
      "verified",
    );
  });

  it("checks PSU capacity, connectors, peak uncertainty and physical form factor independently", () => {
    const low = part("psu", {
      capacityWatts: 300,
      formFactor: "SFX",
      connectors: ["1 × ATX 24-pin"],
    });
    const draft = items(cpu, board, gpu, low, enclosure);
    expect(verdict(draft, "psu-capacity")).toBe("incompatible");
    expect(verdict(draft, "psu-form-factor")).toBe("incompatible");
    expect(verdict(draft, "psu-connectors")).toBe("incompatible");
    expect(verdict(draft, "psu-peak")).toBe("insufficient-information");
    expect(
      check(
        engine.evaluate({
          draft,
          options: {
            powerAssumptions: { auxiliaryWatts: 35, peakAllowanceWatts: 90 },
          },
        }),
        "psu-peak",
      ).nature,
    ).toBe("estimate");
    expect(verdict(full, "psu-connectors")).toBe("verified");
  });

  it("checks radiator stack conflicts, cooler mounts and a reviewed stock cooler", () => {
    expect(
      verdict(
        items(cpu, part("cooling", { supportedSockets: ["LGA1700"] })),
        "cooler-mount",
      ),
    ).toBe("incompatible");
    const aio = part("cooling", { liquidCooled: true, radiatorLengthMm: 240 });
    expect(verdict(items(aio, gpu, enclosure), "radiator-fit")).toBe(
      "incompatible",
    );
    const box = sample.find(({ name }) => name === "AMD Ryzen 5 7600");
    const result = compatibilityEngine.evaluate({
      draft: items(componentSchema.parse(box)),
    });
    expect(
      check(result, "cooler-mount").evidence.map(({ id }) => id),
    ).toContain("amd-7600-boxed-cooler");
    expect(check(result, "cooler-mount").status).toBe(
      "insufficient-information",
    );
    expect(check(result, "cooler-mount").summary).toMatch(/sources disagree/i);
    const documented = createCompatibilityEngine({
      version: "boxed-fixture",
      records: [
        evidence("cpu", { stockCooler: { id: "boxed-fan", socket: "AM5" } }),
      ],
    });
    expect(
      check(documented.evaluate({ draft: items(cpu) }), "cooler-mount").status,
    ).toBe("verified");
  });

  it("assigns storage deterministically with boot, protocol, quantity and mutually disabled ports", () => {
    const draft = items(cpu, board, nvme, sata);
    expect(verdict(draft, "storage-assignment", { bootDriveId: nvme.id })).toBe(
      "verified",
    );
    expect(verdict(items(board, m2sata), "storage-assignment")).toBe(
      "incompatible",
    );
    draft[2].quantity = 2;
    expect(verdict(draft, "storage-assignment")).toBe("incompatible");
    draft[2].quantity = 3;
    expect(verdict(draft, "storage-assignment")).toBe("incompatible");
    draft[2].quantity = 1;
    draft[3].quantity = 5;
    expect(verdict(draft, "storage-assignment")).toBe("incompatible");
  });

  it("validates explicit OS and CUDA requirements and leaves unknown Linux controllers visible", () => {
    const options = {
      os: {
        family: "linux" as const,
        distribution: "Ubuntu",
        driver: "575.57",
      },
      cuda: { toolkit: "12.8", compute: 8.6 },
      vramGiB: { value: 16 },
    };
    expect(verdict(full, "os-architecture", options)).toBe("verified");
    expect(verdict(full, "os-controllers", options)).toBe(
      "insufficient-information",
    );
    expect(
      verdict(full, "os-architecture", {
        os: { family: "windows", version: "11" },
      }),
    ).toBe("incompatible");
    expect(verdict(full, "cuda-device", options)).toBe("verified");
    expect(verdict(full, "cuda-runtime", options)).toBe("verified");
    expect(
      verdict(full, "cuda-runtime", {
        ...options,
        os: { ...options.os, driver: "535.54" },
      }),
    ).toBe("incompatible");
    expect(
      verdict(full, "cuda-device", { ...options, cuda: { compute: 12 } }),
    ).toBe("incompatible");
    expect(verdict(full, "vram-minimum", options)).toBe("incompatible");
    expect(
      verdict(full, "vram-minimum", {
        ...options,
        vramGiB: { value: 16, importance: "preferred" },
      }),
    ).toBe("warning");
  });

  it("accepts four displays and rejects a fifth Wacom One 14 or a USB-C video route without supported ports", () => {
    const options = { displays: [{ quantity: 4, mode: sourceMode }] };
    const report = engine.evaluate({ draft: full, options });
    expect(check(report, "display-topology").status).toBe("verified");
    const wacom = { deviceId: "wacom-one-14-dtc141" };
    const report5 = engine.evaluate({
      draft: full,
      options: { ...options, peripherals: [wacom] },
    });
    expect(check(report5, "display-topology").specs.simultaneous).toBe(5);
    expect(check(report5, "display-topology").status).toBe("incompatible");
    expect(verdict(full, "display-topology", { peripherals: [wacom] })).toBe(
      "incompatible",
    );
    expect(
      verdict(full, "display-topology", {
        peripherals: [{ deviceId: "unknown-device" }],
      }),
    ).toBe("insufficient-information");
    const card = componentSchema.parse(
      sample.find(
        ({ id }) => id === "opendb-ad2dd5e9-8853-49cb-857e-f1d80e3a5d13",
      ),
    );
    const real = compatibilityEngine.evaluate({
      draft: items(cpu, card),
      options,
    });
    expect(check(real, "display-topology").specs.discreteLimit).toBe(4);
    expect(check(real, "display-topology").status).toBe(
      "insufficient-information",
    );
  });

  it("keeps a partial draft unresolved, validates input, and produces a stable versioned report", () => {
    const draft = Object.freeze(items(cpu));
    expect(engine.evaluate({ draft: [...draft] }).complete).toBe(false);
    expect(() =>
      engine.evaluate({ draft: [{ ...draft[0], quantity: 2 }] }),
    ).toThrow();
    expect(() =>
      engine.evaluate({ draft: [...draft], evidenceVersion: "wrong" }),
    ).toThrow(/evidence version/);
    const report = engine.evaluate({ draft: full, options: { bios: "V2" } });
    expect(report.complete).toBe(true);
    expect(report.overall).toBe("verified");
    expect(detailedResultSchema.parse(report)).toEqual(report);
    expect(engine.evaluate({ draft: full, options: { bios: "V2" } })).toEqual(
      report,
    );
    expect(full[0].quantity).toBe(1);
  });

  it("retains disagreements and does not independently verify user evidence", () => {
    const entered = (record: Evidence) => ({
      id: record.id,
      subjectId: record.subjectId,
      manufacturer: record.manufacturer,
      license: record.license,
      retrievedAt: record.retrievedAt,
      facts: record.facts,
      url: record.url,
      relatedId: record.relatedId,
    });
    const conflict = {
      ...entered(evidence("cpu", { memoryMaxGiB: 8 })),
      id: "conflicting-source",
    };
    const report = engine.evaluate({ draft: full, userEvidence: [conflict] });
    expect(check(report, "memory-capacity").status).toBe(
      "insufficient-information",
    );
    expect(
      check(report, "memory-capacity").evidence.map(({ status }) => status),
    ).toEqual(["reviewed", "user"]);
    const current = compatibilityEngine.evaluate({
      draft: items(cpu, board),
      options: { bios: "V2" },
      userEvidence: [
        entered(
          evidence(
            "motherboard",
            { cpuSupport: { supported: true, minBios: "V2" } },
            "cpu",
          ),
        ),
      ],
    });
    expect(check(current, "bios-version")).toMatchObject({
      status: "warning",
      blocksCompletion: true,
    });
    expect(current.overall).toBe("insufficient-information");
  });

  it("preserves locks and classifies candidates without modifying the draft", () => {
    const selection: Draft = [
      { part: cpu, quantity: 1, locked: true },
      { part: board, quantity: 1, locked: false },
    ];
    const other = part("cpu", { id: "intel", socket: "LGA1700" });
    const locked = engine.evaluateCandidate({ draft: selection }, other);
    expect(locked.reason).toMatch(/unlock/i);
    expect(matchesCompatibility(locked, "incompatible")).toBe(true);
    expect(matchesCompatibility(locked, "no-conflict")).toBe(false);
    expect(replacements({ draft: selection }, cpu, [other])).toEqual([]);
    const compatibleSocket = part("cooling", {
      id: "other-cooler",
      supportedSockets: ["AM5"],
    });
    const candidate = engine.evaluateCandidate(
      { draft: selection },
      compatibleSocket,
    );
    expect(matchesCompatibility(candidate, "needs-evidence")).toBe(true);
    expect(matchesCompatibility(candidate, "verified")).toBe(false);
    expect(selection[0].part.id).toBe(cpu.id);
  });
});

it("recognizes the real pen display on an explicitly capable synthetic single-cable port", () => {
  const penGpu = part("gpu", { id: "pen-host", gpuManufacturer: "NVIDIA" });
  const result = createCompatibilityEngine({
    version: "wacom-host-fixture",
    records: [
      ...bundledEvidence.records,
      evidence(penGpu.id, {
        activeDisplays: 1,
        outputs: [
          {
            id: "usb-c-video",
            connection: "USB-C DP Alt Mode",
            modes: [sourceMode],
            usbData: true,
            watts: 7.5,
          },
        ],
      }),
    ],
  }).evaluate({
    draft: items(penGpu),
    options: { peripherals: [{ deviceId: "wacom-one-14-dtc141" }] },
  });
  const finding = check(result, "display-topology");
  expect(finding.status).toBe("verified");
  expect(finding.evidence.map(({ id }) => id)).toContain(
    "wacom-one-14-usb-c-power",
  );
});

it("does not mix a graphics driver version into a separately identified Linux controller check", () => {
  const networkBoard = part("motherboard", { id: "network-board" });
  const engine = createCompatibilityEngine({
    version: "wifi-fixture",
    records: [
      ...bundledEvidence.records,
      evidence(networkBoard.id, {
        controllers: [{ kind: "wifi", model: "Intel Wi-Fi 6E AX210" }],
      }),
    ],
  });
  const draft = items(networkBoard);
  const options = {
    os: { family: "linux" as const, kernel: "6.8", driver: "570.12" },
    networking: [{ kind: "wifi" as const }],
  };
  expect(
    check(engine.evaluate({ draft, options }), "networking-required").status,
  ).toBe("insufficient-information");
  const supported = {
    ...options,
    os: {
      ...options.os,
      deviceFirmware: { "Intel Wi-Fi 6E AX210": "linux-firmware" },
    },
  };
  expect(
    check(engine.evaluate({ draft, options: supported }), "networking-required")
      .status,
  ).toBe("verified");
  expect(
    check(
      engine.evaluate({
        draft,
        options: { ...supported, os: { ...supported.os, kernel: "5.9" } },
      }),
      "networking-required",
    ).status,
  ).toBe("incompatible");
});

it("verifies a priced configuration against a fully evidenced synthetic hardware set", () => {
  const qualifiedPsu = componentSchema.parse({ ...psu, modular: "fully" });
  const qualifiedCase = componentSchema.parse({ ...enclosure, frontUsb: [] });
  const fixed = items(
    cpu,
    board,
    memory,
    gpu,
    qualifiedPsu,
    qualifiedCase,
    cooler,
    nvme,
  ).map((entry) => ({ ...entry, locked: true }));
  const fixtureEngine = createCompatibilityEngine({
    version: "optimizer-fixture",
    records: [
      ...core.map((record) => {
        if (record.subjectId === gpu.id)
          return { ...record, facts: { ...record.facts, sustainedWatts: 210 } };
        if (record.subjectId === memory.id)
          return {
            ...record,
            facts: { ...record.facts, sustainedWatts: 8, peakWatts: 10 },
          };
        return record;
      }),
    ],
  });
  const result = createOptimizationEngine(fixtureEngine).optimize(
    {
      evaluatedAt: now,
      draft: fixed,
      options: {
        bios: "V2",
        displays: [{ quantity: 1, connections: ["HDMI"], mode: sourceMode }],
      },
      requirements: {
        budgetCents: 80_000,
        workload: "general",
        operatingSystem: "either",
        notes: "Fictional test fixture",
        lockedComponentIds: [],
        preferences: defaultRetailerPreferences,
        planning: {
          includesShipping: true,
          includesTax: true,
          budgetCeilingExclusive: true,
        },
      },
      components: fixed.map(({ part }) => part),
      offers: fixed.map(({ part }) => ({
        offer: retailerResultSchema.parse({
          id: `quote-${part.id}`,
          componentId: part.id,
          title: part.name,
          retailerId: "newegg",
          currency: "USD",
          condition: "new",
          marketplace: false,
          homeDelivery: true,
          availability: "in-stock",
          priceCents: 5000,
          shippingCents: 0,
          taxCents: 0,
          shippingStatus: "confirmed-free",
          match: { status: "exact", evidence: ["Fictional exact match"] },
          source,
        }),
      })),
    },
    { now: () => 0 },
  );
  expect(result.candidates[0]?.unresolved).toEqual([]);
  expect(result.candidates[0]).toMatchObject({
    eligibility: "verified",
    budget: { status: "verified", budgetAmountCents: 40_000 },
  });
});
