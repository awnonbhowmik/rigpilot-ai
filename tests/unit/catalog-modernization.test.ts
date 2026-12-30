import { expect, it } from "vitest";
import { catalogSearchSchema, parseCatalogSearch } from "@/schemas/catalog";
import { componentSchema } from "@/schemas/domain";
import {
  curatedCatalog,
  curatedCounts,
  curatedParts,
} from "@/features/catalog/model/curated";
import { catalogCohorts } from "@/features/catalog/model/cohorts";
import { shortlistCandidates } from "@/features/catalog/model/candidate-selection";
import { createMemoryCatalog } from "@/features/catalog/model/memory-provider";
import {
  hardwarePlatform,
  productFamily,
} from "@/features/catalog/model/discovery";
import { catalogURL } from "@/features/catalog/model/links";
import manifest from "../../data/catalog/manifest.json";
import sample from "../../public/catalog-data/sample.json";
import optimizer from "../../public/catalog-data/optimizer.json";

it("preserves pinned identities and both prior subsets in the expanded catalog", () => {
  const ids = new Set(curatedParts.map(({ id }) => id));
  expect(ids.size).toBe(634);
  expect(ids.size).toBe(curatedParts.length);
  expect(curatedCounts).toEqual({
    cpu: 78,
    gpu: 108,
    motherboard: 90,
    memory: 82,
    storage: 72,
    psu: 72,
    case: 68,
    cooling: 64,
  });
  expect([...sample, ...optimizer].every(({ id }) => ids.has(id))).toBe(true);
  expect(
    curatedParts.every(
      ({ id, source, productImage }) =>
        id === "opendb-" + source.reference &&
        source.revision === manifest.revision &&
        source.license === "CC-BY-NC-SA-4.0" &&
        source.mode === "external" &&
        !productImage,
    ),
  ).toBe(true);
});

it("ranks exact part numbers and punctuation variants without merging desktop and mobile", async () => {
  const base = curatedParts.find((part) => part.kind === "gpu");
  if (!base) throw new Error("The catalog must include graphics cards.");
  const desktop = {
    ...base,
    id: "desktop-3060",
    name: "Zeta GeForce RTX 3060",
    graphicsProcessor: "GeForce RTX 3060",
    lengthMm: 210,
    model: "Board 3060",
    modelNumbers: ["ZZ-3060"],
  };
  const mobile = {
    ...base,
    id: "mobile-3060",
    name: "Alpha GeForce RTX 3060 Laptop GPU",
    graphicsProcessor: "GeForce RTX 3060 Laptop GPU",
    model: "Notebook board",
    modelNumbers: ["ZZ-3060-L"],
  };
  const catalog = createMemoryCatalog("test", [mobile, desktop]);
  const browse = (query: Parameters<typeof catalogSearchSchema.parse>[0]) =>
    catalog.browse(catalogSearchSchema.parse(query)).then(({ items }) => items);
  for (const name of ["RTX3060", "rtx 3060", "GeForce RTX 3060"]) {
    expect(
      new Set((await browse({ name, sort: "relevance" })).map(({ id }) => id)),
    ).toEqual(new Set([desktop.id, mobile.id]));
  }
  expect(
    (await browse({ name: "zz 3060", sort: "relevance" })).map(({ id }) => id),
  ).toEqual([desktop.id, mobile.id]);
  expect(hardwarePlatform(desktop)).toBe("Desktop");
  expect(hardwarePlatform(mobile)).toBe("Mobile");
  expect(productFamily(desktop)).toBe("GeForce RTX 3060");
  expect(productFamily(mobile)).toBe("GeForce RTX 3060 Laptop GPU");
  expect(
    (
      await browse({
        kind: "gpu",
        name: "rtx3060",
        filters: { platform: { values: ["Desktop"] } },
      })
    ).map(({ id }) => id),
  ).toEqual([desktop.id]);
});

it("round-trips combined facets, validates ranges, and paginates deterministically", async () => {
  const params = new URLSearchParams(
    "kind=cpu&f-socket=AM4&f-socket=AM5&manufacturer=AMD&min-cores=6&max-cores=8&pageSize=3&sort=capacity",
  );
  const parsed = parseCatalogSearch(params);
  if (!parsed.success) throw parsed.error;
  const url = new URL(catalogURL(parsed.data), "https://rigpilot.invalid");
  url.searchParams.set("kind", "cpu");
  expect(parseCatalogSearch(url.searchParams)).toMatchObject({
    success: true,
    data: parsed.data,
  });
  const first = await curatedCatalog.browse(parsed.data);
  const second = await curatedCatalog.browse({ ...parsed.data, page: 2 });
  expect(first.items).toHaveLength(3);
  expect(first.hasNext).toBe(true);
  expect(second.total).toBe(first.total);
  expect(
    [...first.items, ...second.items].every(
      (part) =>
        part.kind === "cpu" &&
        part.manufacturer === "AMD" &&
        ["AM4", "AM5"].includes(part.socket ?? "") &&
        part.cores !== undefined &&
        part.cores >= 6 &&
        part.cores <= 8,
    ),
  ).toBe(true);
  expect(
    new Set([...first.items, ...second.items].map(({ id }) => id)).size,
  ).toBe(6);
  expect(
    parseCatalogSearch(new URLSearchParams("kind=cpu&min-cores=8&max-cores=6"))
      .success,
  ).toBe(false);
  expect(
    parseCatalogSearch(new URLSearchParams("kind=cpu&min-lengthMm=20")).success,
  ).toBe(false);
});

it("ranks measured products only within the selected public protocol", async () => {
  const cohort = (await catalogCohorts()).find(
    ({ kind, records }) =>
      kind === "cpu" &&
      records.filter(({ componentId }) =>
        curatedParts.some(({ id }) => id === componentId),
      ).length > 1,
  );
  if (!cohort) throw new Error("Expected a comparable processor cohort.");
  const { items } = await curatedCatalog.browse(
    catalogSearchSchema.parse({
      kind: "cpu",
      sort: "benchmark",
      cohort: cohort.id,
    }),
  );
  const scores = items.map(
    ({ id }) =>
      cohort.records.find(({ componentId }) => componentId === id)?.score,
  );
  const measured = scores.filter(
    (score): score is number => score !== undefined,
  );
  expect(measured.length).toBeGreaterThan(1);
  expect(scores.slice(0, measured.length)).toEqual(
    [...measured].sort((a, b) => (cohort.direction === "min" ? a - b : b - a)),
  );
  expect(
    scores.slice(measured.length).every((value) => value === undefined),
  ).toBe(true);
});

it("keeps a well-documented late-alphabet candidate and diversifies CPU platforms", () => {
  const cpu = curatedParts.find(
    (part) => part.kind === "cpu" && part.socket === "AM5",
  );
  if (!cpu) throw new Error("Expected an AM5 processor.");
  const crowded = Array.from({ length: 16 }, (_, index) => ({
    ...cpu,
    id: "amd-" + index,
    name: "A early " + index,
  }));
  const expert = {
    ...cpu,
    id: "intel-relevant",
    name: "ZZZ Workstation",
    manufacturer: "Intel",
    socket: "LGA1700",
    cores: 16,
  };
  const parts = shortlistCandidates(
    [...crowded, expert],
    { workload: "development" },
    new Set([expert.id]),
    2,
  );
  expect(parts.map((part) => part.id)).toContain(expert.id);
  expect(
    new Set(
      parts.map((part) => (part.kind === "cpu" ? part.socket : undefined)),
    ).size,
  ).toBe(2);
});

it("accepts only local reviewed image references with dimensions and attribution", () => {
  const part = curatedParts[0];
  const productImage = {
    path: "/hardware-images/covered-model.webp",
    alt: "Test processor",
    width: 320,
    height: 240,
    source: "https://example.org/asset-policy",
    license: "Example permission",
    credit: "Example manufacturer",
  };
  expect(componentSchema.safeParse({ ...part, productImage }).success).toBe(
    true,
  );
  expect(
    componentSchema.safeParse({
      ...part,
      productImage: {
        ...productImage,
        path: "https://example.org/product.webp",
      },
    }).success,
  ).toBe(false);
  expect(
    componentSchema.safeParse({
      ...part,
      productImage: { ...productImage, license: undefined },
    }).success,
  ).toBe(false);
});

it("defaults explicit builder pickers to list and preserves their grid override in URLs", () => {
  const query = parseCatalogSearch(new URLSearchParams("kind=cpu&pick=add"));
  expect(query.data?.layout).toBe("list");
  expect(parseCatalogSearch(new URLSearchParams("kind=cpu")).data?.layout).toBe(
    "grid",
  );
  expect(catalogURL({ kind: "cpu", layout: "grid", pick: "add" })).toBe(
    "/catalog/category/processors?layout=grid&pick=add",
  );
  expect(
    parseCatalogSearch(new URLSearchParams("kind=cpu&pick=replace")).success,
  ).toBe(false);
});

it("filters exact variants before paginating families", async () => {
  const query = {
    kind: "storage",
    name: "Samsung 990 Pro",
    grouped: true,
    pageSize: 1,
  };
  const page = await curatedCatalog.browse(catalogSearchSchema.parse(query));
  expect(page).toMatchObject({ total: 2, listingTotal: 1, hasNext: false });
  const parts = [page.items[0], ...page.variants![page.items[0].id]];
  expect(
    parts.map((part) => part.kind === "storage" && part.capacityGB).sort(),
  ).toEqual([2000, 4000]);
  const filtered = await curatedCatalog.browse(
    catalogSearchSchema.parse({
      ...query,
      filters: { capacityGB: { min: 4000 } },
    }),
  );
  expect(filtered).toMatchObject({ total: 1, listingTotal: 1, variants: {} });
  expect(filtered.items[0].name).toContain("4TB");

  const memory = await curatedCatalog.browse(
    catalogSearchSchema.parse({
      kind: "memory",
      name: "Kingston Fury Beast",
      grouped: true,
    }),
  );
  const kits = Object.values(memory.variants ?? {}).flat();
  expect(kits.length).toBeGreaterThan(0);
  for (const part of memory.items) {
    const variants = memory.variants?.[part.id] ?? [];
    expect(
      variants.every(
        (variant) =>
          variant.kind === "memory" &&
          part.kind === "memory" &&
          variant.generation === part.generation,
      ),
    ).toBe(true);
  }
});
