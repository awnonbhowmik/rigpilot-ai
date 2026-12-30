import { expect, it } from "vitest";
import { curatedParts } from "@/features/catalog/model/curated";
import { groupVariants } from "@/features/catalog/model/variants";
import {
  bundledEvidence,
  manufacturerEvidence,
} from "@/features/compatibility/model/evidence";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import type { CompatibilityContext } from "@/features/compatibility/model/context";
import { defaultRetailerPreferences } from "@/config/retailers";
import { hardwareCohorts } from "@/lib/hardware/cohorts";
import { accessoryPhoto, catalogPhoto } from "@/lib/hardware/catalog-photos";
import {
  displayHardwareVisual,
  resolveAccessoryVisual,
  resolveHardwareVisual,
} from "@/lib/hardware/visuals";
import {
  accessoryCatalog,
  plannedAccessories,
} from "@/lib/hardware/accessories";
import { hardware } from "@/features/owner/model/model";
import { buildCosts } from "@/features/optimizer/model/costing";
import { optimizationContextSchema } from "@/features/optimizer/model/context";
import {
  photoLicenseUrl,
  productImage,
  reviewedImages,
} from "@/lib/hardware/images";
import { partEvidence } from "@/lib/hardware/status";
import { shortlistCandidates } from "@/features/catalog/model/candidate-selection";
import { matchProduct } from "@/lib/retailers/matching";
import benchmarks from "../../public/benchmark-data/blender.json";
import { existsSync } from "node:fs";

const part = (prefix: string) => {
  const found = curatedParts.find(({ id }) =>
    id.startsWith("opendb-" + prefix),
  );
  if (!found) throw new Error(`Missing catalog part ${prefix}`);
  return found;
};
const entry = (prefix: string, quantity = 1, locked = false) => ({
  part: part(prefix),
  quantity,
  locked,
});
function report(
  draft: CompatibilityContext["draft"],
  options: CompatibilityContext["options"] = {},
) {
  return compatibilityEngine.evaluate({ draft, options });
}
const find = (result: ReturnType<typeof report>, rule: string) => {
  const check = result.checks.find((item) => item.rule === rule);
  if (!check) throw new Error(`Missing rule ${rule}`);
  return check;
};

it("validates reviewed sources, stable hardware IDs, images and complementary cohort members", () => {
  expect(manufacturerEvidence.records.length).toBeGreaterThan(35);
  expect(bundledEvidence.records.length).toBe(
    manufacturerEvidence.records.length + 29,
  );
  const ids = new Set(
    [...curatedParts, ...accessoryCatalog].map(({ id }) => id),
  );
  for (const row of manufacturerEvidence.records) {
    expect(ids.has(row.subjectId)).toBe(true);
    if (row.relatedId) expect(ids.has(row.relatedId)).toBe(true);
    const product = curatedParts.find(({ id }) => id === row.subjectId);
    if (product) expect(row.model).toBe(product.name);
  }
  for (const cohort of hardwareCohorts) {
    const kinds = new Set(cohort.parts.map((id) => part(id.slice(7)).kind));
    for (const kind of [
      "cpu",
      "motherboard",
      "memory",
      "storage",
      "psu",
      "case",
      "cooling",
    ] as const)
      expect(kinds.has(kind)).toBe(true);
  }
  expect(reviewedImages.length).toBeGreaterThan(3);
  for (const { id, productImage } of reviewedImages) {
    expect(ids.has(id)).toBe(true);
    expect(photoLicenseUrl(productImage.license)).toMatch(
      /^https:\/\/creativecommons\.org\//,
    );
    expect(productImage.source).toContain("commons.wikimedia.org");
    expect(existsSync("public" + productImage.thumbnailPath)).toBe(true);
  }
  expect(productImage(part("7564da71"))).toMatchObject({
    license: "CC0-1.0",
    width: 719,
    height: 720,
  });
  expect(existsSync("public" + reviewedImages[0].productImage.path)).toBe(true);
  expect(productImage(part("6b03b443"))?.path).toBe(
    "/hardware-images/ryzen-5-7600.webp",
  );
  expect(productImage(part("ff4b4766"))).toBeUndefined();
  expect(benchmarks).toHaveLength(31);
  expect(new Set(benchmarks.map(({ workload }) => workload))).toEqual(
    new Set(["rendering"]),
  );
});

it("finds a reviewed photo for every real variant and accessory while keeping demo art fictional", () => {
  for (const listing of groupVariants(curatedParts)) {
    for (const variant of listing) {
      const { photo, figure } = resolveHardwareVisual(variant.kind, variant);
      expect(existsSync("public" + figure.path)).toBe(true);
      expect(photo, variant.name).toBeDefined();
      expect(photo?.scope).toBe(productImage(variant) ? "exact" : "reference");
      expect(existsSync("public" + photo?.asset.path)).toBe(true);
      expect(existsSync("public" + photo?.asset.thumbnailPath)).toBe(true);
    }
  }
  const cooler = part("47be70e3");
  expect(productImage(cooler)).toBeUndefined();
  expect(
    displayHardwareVisual(resolveHardwareVisual(cooler.kind, cooler), true),
  ).toMatchObject({
    scope: "ai-illustration",
    label: "AI illustration",
    path: "/hardware-images/ai-nh-d15-chromax-black-thumb.webp",
  });
  for (const accessory of accessoryCatalog) {
    const { scope, asset } = accessoryPhoto(accessory);
    expect(
      existsSync("public" + resolveAccessoryVisual(accessory).figure.path),
    ).toBe(true);
    expect(scope).toBe("reference");
    expect(existsSync("public" + asset.path)).toBe(true);
    expect(existsSync("public" + asset.thumbnailPath)).toBe(true);
  }
  const picturedPart = part("70bae351");
  expect(catalogPhoto(picturedPart)?.scope).toBe("exact");
  expect(
    catalogPhoto({
      ...picturedPart,
      source: { ...picturedPart.source, mode: "demonstration" },
    }),
  ).toBeUndefined();
});

it("provides specific original figures for database-only, custom and demo hardware", () => {
  const cpu = part("7564da71");
  const fromDatabase = resolveHardwareVisual("cpu", {
    ...cpu,
    id: "opendb-00000000-0000-0000-0000-000000000000",
    manufacturer: "Example",
  });
  expect(fromDatabase.figure.path).toMatch(/\/figures\/cpu\.svg$/);
  const custom = resolveHardwareVisual("cpu", {
    ...cpu,
    source: { ...cpu.source, mode: "user" },
  });
  expect(custom.photo).toBeUndefined();
  expect(existsSync("public" + custom.figure.path)).toBe(true);
  const demo = resolveHardwareVisual("cpu", {
    ...cpu,
    source: { ...cpu.source, mode: "demonstration" },
  });
  expect(demo).toMatchObject({ demonstration: true, photo: undefined });
  expect(resolveAccessoryVisual().figure.path).toMatch(/\/accessory\.svg$/);
});

it("keeps exact listed CPU support distinct from known firmware and neighboring board models", () => {
  const office = [entry("7564da71"), entry("eb69638")];
  expect(find(report(office), "cpu-support").status).toBe("verified");
  expect(find(report(office), "bios-version").status).toBe(
    "insufficient-information",
  );
  expect(find(report(office, { bios: "P1.80" }), "bios-version").status).toBe(
    "verified",
  );
  expect(
    find(report([office[0], entry("de2224a3")]), "cpu-support").status,
  ).toBe("insufficient-information");
  const am5 = [entry("5b3f1331"), entry("92c363b9")];
  expect(find(report(am5, { bios: "1.18" }), "bios-version").status).toBe(
    "incompatible",
  );
  expect(find(report(am5, { bios: "3.10" }), "bios-version").status).toBe(
    "verified",
  );
  expect(
    find(report(am5, { bios: "3.99-unlisted" }), "bios-version").status,
  ).toBe("insufficient-information");
  expect(
    find(report([entry("ff4b4766"), entry("33a8da01")]), "bios-version").status,
  ).toBe("verified");
});

it("retains contradictory memory limits and checks two or four DIMMs at documented rates", () => {
  const board = entry("92c363b9");
  const cpu = entry("ac833b07");
  const conflicted = part("5b3f1331");
  expect(partEvidence(conflicted).conflicts[0]).toMatch(/256 and 96/);
  const issue = find(
    report([
      { part: conflicted, quantity: 1, locked: false },
      board,
      entry("df44f9e3", 2),
    ]),
    "memory-capacity",
  );
  expect(issue.status).toBe("insufficient-information");
  expect(issue.missing).toContain(
    "reconcile conflicting evidence for memoryMaxGiB",
  );
  for (const kit of ["912ddf9f", "df44f9e3"]) {
    for (const quantity of [1, 2]) {
      const speed = find(
        report([cpu, board, entry(kit, quantity)]),
        "memory-speed",
      );
      expect(JSON.stringify(speed)).toContain(quantity === 1 ? "5200" : "3600");
    }
  }
});

it("reviews economical gaming clearance and flags a five-display Ubuntu build honestly", () => {
  const office = report([
    entry("7564da71"),
    entry("eb69638"),
    entry("3f362ffe"),
    entry("eebdf290"),
    entry("901dd0ed"),
    entry("92016302"),
    entry("093c566d"),
  ]);
  expect(find(office, "graphics-source").summary).toContain(
    "integrated graphics",
  );
  const fit = report([
    entry("04984638"),
    entry("eb69638"),
    entry("3f362ffe"),
    entry("eebdf290"),
    entry("901dd0ed"),
    entry("6224e208"),
    entry("093c566d"),
    entry("a6731520"),
  ]);
  expect(find(fit, "gpu-clearance").status).toBe("verified");
  expect(
    find(fit, "psu-connectors").evidence.map((x) => x.subjectId),
  ).toContain(part("901dd0ed").id);
  const draft = [
    entry("6b03b443"),
    entry("92c363b9"),
    entry("df44f9e3"),
    entry("eebdf290"),
    entry("901dd0ed"),
    entry("6224e208"),
    entry("093c566d"),
    entry("e92b889c"),
  ];
  const result = report(draft, {
    displays: [{ quantity: 4 }],
    peripherals: [{ deviceId: "wacom-one-14-dtc141" }],
    os: { family: "linux", distribution: "Ubuntu", kernel: "6.8" },
    cuda: { compute: 8.6 },
  });
  const display = find(result, "display-topology");
  expect(display.specs).toMatchObject({ simultaneous: 5, discreteLimit: 4 });
  expect(display.status).toBe("insufficient-information");
  expect(display.missing.join(" ")).toMatch(/hybrid/);
  const named = find(
    report(draft, {
      displays: [{ name: "General monitors", quantity: 4 }],
      accessories: [{ id: "dell-p2422h", quantity: 4, owned: 0 }],
      peripherals: [{ deviceId: "wacom-one-14-dtc141" }],
    }),
    "display-topology",
  );
  expect(named.specs).toMatchObject({ simultaneous: 5, discreteLimit: 4 });
});

it("includes bounded accessory quantities and owned units in the purchase calculation", () => {
  const input = optimizationContextSchema.parse({
    draft: [entry("eebdf290", 1, true)],
    components: [part("eebdf290")],
    owned: [{ part: part("eebdf290"), quantity: 1 }],
    requirements: {
      budgetCents: 80000,
      notes: "Owned SSD",
      workload: "development",
      operatingSystem: "linux",
      lockedComponentIds: [part("eebdf290").id],
      preferences: defaultRetailerPreferences,
    },
    options: {
      accessories: [
        { id: "noctua-nf-p12-redux-1700-pwm", quantity: 2, owned: 1 },
      ],
      peripherals: [{ deviceId: "wacom-one-14-dtc141" }],
    },
    evaluatedAt: "2026-12-29T13:41:00Z",
  });
  const { purchases, budget } = buildCosts(input).budget(input.draft);
  expect(
    purchases.map(({ componentId, purchase, owned }) => ({
      componentId,
      purchase,
      owned,
    })),
  ).toEqual([
    { componentId: part("eebdf290").id, purchase: 0, owned: 1 },
    { componentId: "noctua-nf-p12-redux-1700-pwm", purchase: 1, owned: 1 },
    { componentId: "wacom-one-14-dtc141", purchase: 1, owned: 0 },
  ]);
  expect(budget.status).toBe("unresolved");
  const planned = plannedAccessories({
    accessories: [{ id: "wacom-ack45719z", quantity: 1, owned: 1 }],
    adapters: [{ id: "wacom-ack45719z", quantity: 2 }],
  });
  expect(planned).toHaveLength(1);
  expect(planned[0]).toMatchObject({ owned: 1, quantity: 2 });
  const actual = accessoryCatalog[0];
  expect(
    hardware.safeParse({
      type: "accessory",
      catalogId: actual.id,
      name: actual.name,
      manufacturer: actual.manufacturer,
      model: actual.model,
    }).success,
  ).toBe(true);
  expect(
    hardware.safeParse({
      type: "accessory",
      catalogId: actual.id,
      name: "Wrong model",
    }).success,
  ).toBe(false);
  const fans = report([entry("6224e208")], {
    accessories: [{ id: actual.id, quantity: 6, owned: 0 }],
  });
  expect(find(fans, "accessory-fan-mounts").status).toBe("incompatible");
});

it("keeps platform choices bounded and rejects listings with a conflicting exact identifier", () => {
  expect(
    shortlistCandidates(
      curatedParts,
      { workload: "development", socket: "AM5", cuda: true },
      new Set(),
      8,
    ),
  ).toHaveLength(64);
  expect(matchProduct(part("f5b7becd"), "ASRock B760M Pro RS/D4").status).toBe(
    "rejected",
  );
  expect(matchProduct(part("cbbbe76c"), "Intel Core Ultra 5 225F").status).toBe(
    "rejected",
  );
});
