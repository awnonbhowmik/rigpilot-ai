import { describe, expect, it } from "vitest";
import { normalizeOpenDbRecord } from "../../scripts/catalog/normalize";
import {
  processCatalog,
  type ImportIssue,
} from "../../scripts/catalog/pipeline";
import { createMemoryCatalog } from "@/features/catalog/model/memory-provider";
import { demoCatalog } from "@/features/catalog/model/demo-provider";
import { catalogSearchSchema, parseCatalogSearch } from "@/schemas/catalog";
import { componentSchema } from "@/schemas/domain";
import { editDraft, draftSchema } from "@/features/catalog/model/draft";
import { compatibilityEngine } from "@/features/compatibility/model/engine";
import type { Component } from "@/types/domain";
import {
  CatalogUnavailableError,
  guardCatalog,
  selectCatalog,
} from "@/features/catalog/model/service";
import dataset from "../../public/catalog-data/sample.json";
import manifest from "../../data/catalog/manifest.json";

const uid = "6b03b443-7b22-491c-b301-7e2a285359df";
const path = `open-db/CPU/${uid}.json`;
const raw = {
  opendb_id: uid,
  metadata: {
    name: " Example   CPU ",
    manufacturer: " Example ",
    releaseYear: 2024,
  },
  socket: "LGA 1700",
  cores: { total: 6, threads: 12 },
  clocks: { performance: { base: 3.5 } },
  specifications: {
    memory: { types: ["DDR4"] },
    integratedGraphics: { model: "None" },
  },
};

describe("pinned catalog normalization", () => {
  it("normalizes typed facts, leaves missing fields absent, and retains source identity", () => {
    const first = normalizeOpenDbRecord(path, raw);
    expect(first).toMatchObject({
      id: `opendb-${uid}`,
      name: "Example CPU",
      manufacturer: "Example",
      kind: "cpu",
      socket: "LGA1700",
      cores: 6,
      integratedGraphics: false,
      supportedMemory: ["DDR4"],
      source: { reference: uid, mode: "external", revision: manifest.revision },
    });
    if (first.kind !== "cpu") throw new Error("Expected a processor.");
    expect(first.graphicsModel).toBeUndefined();
    expect(first.boostClockGhz).toBeUndefined();
    expect(first.source.verifiedAt).toBeUndefined();
    expect(
      normalizeOpenDbRecord(path, { ...raw, metadata: { name: "Renamed CPU" } })
        .id,
    ).toBe(first.id);
    expect(() =>
      normalizeOpenDbRecord(path, { ...raw, opendb_id: "bad" }),
    ).toThrow();
  });

  it("quarantines malformed input and records duplicate and incomplete rows", async () => {
    const rejected = path.replace(uid, "19fbd8f2-a226-4b83-9e5d-683db638d337");
    const issues: ImportIssue[] = [];
    const report = await processCatalog(
      [path, path, rejected],
      async (input) => (input === path ? JSON.stringify(raw) : "{ malformed"),
      {
        async write(parts) {
          return { imported: parts.length, updated: 0, unchanged: 0 };
        },
        async issues(batch) {
          issues.push(...batch);
        },
      },
    );
    expect(report).toMatchObject({
      duplicate: 1,
      rejected: 1,
      incomplete: 1,
      imported: 1,
      byCategory: { cpu: 1 },
    });
    expect(issues.map((entry) => entry.kind)).toEqual([
      "incomplete",
      "duplicate",
      "rejected",
    ]);
    expect(issues[2].path).toBe(rejected);
  });

  it("ships three validated records per category and preserves unknown GPU features", () => {
    const parts = dataset.map((item) => componentSchema.parse(item));
    expect(parts).toHaveLength(24);
    const gpu = parts.find((part) => part.kind === "gpu");
    expect(gpu && "cuda" in gpu).toBe(false);
    expect(new Set(parts.map(({ kind }) => kind)).size).toBe(8);
  });
});

describe("catalog browsing", () => {
  const provider = createMemoryCatalog("test-sample", dataset);

  it("finds manufacturer, model number and category-specific specifications", async () => {
    const part = componentSchema.parse(
      dataset.find((item) => item.kind === "storage" && "modelNumbers" in item),
    );
    const number = part.modelNumbers?.[0];
    expect(number).toBeTruthy();
    expect(
      (await provider.search({ name: number ?? "", kind: "storage" })).map(
        ({ id }) => id,
      ),
    ).toContain(part.id);
    const gpu = await provider.browse(
      catalogSearchSchema.parse({
        manufacturer: " Sapphire ",
        kind: "gpu",
        spec: "16",
      }),
    );
    expect(gpu.items).toHaveLength(1);
    expect(gpu.items[0].manufacturer).toBe("Sapphire");
  });

  it("validates query size and preserves deterministic ordering across pages", async () => {
    expect(parseCatalogSearch(new URLSearchParams("page=101")).success).toBe(
      false,
    );
    expect(
      parseCatalogSearch(new URLSearchParams("kind=gpu&spec=no")).success,
    ).toBe(false);
    expect(
      parseCatalogSearch(new URLSearchParams("kind=cpu&kind=gpu")).success,
    ).toBe(false);
    expect(
      parseCatalogSearch(new URLSearchParams("nothing=unknown")).success,
    ).toBe(false);
    const first = await provider.browse(
      catalogSearchSchema.parse({ pageSize: "8" }),
    );
    const second = await provider.browse(
      catalogSearchSchema.parse({ page: "2", pageSize: "8" }),
    );
    expect(first.hasNext && second.hasNext).toBe(true);
    expect(first.items).toHaveLength(8);
    expect(second.items).toHaveLength(8);
    expect(
      first.items.some((part) => second.items.some(({ id }) => id === part.id)),
    ).toBe(false);
  });

  it("keeps the demo available and redacts database errors", async () => {
    const query = catalogSearchSchema.parse({});
    const offline = guardCatalog({
      ...provider,
      async browse() {
        throw new Error("private database message");
      },
    });
    const providers = {
      demo: demoCatalog,
      sample: provider,
      postgres: () => offline,
    };
    await expect(
      selectCatalog("hardware", "postgres", providers).browse(query),
    ).rejects.toBeInstanceOf(CatalogUnavailableError);
    const demo = await selectCatalog("demo", "postgres", providers).browse(
      query,
    );
    expect(
      demo.items.every(({ source }) => source.mode === "demonstration"),
    ).toBe(true);
  });
});

describe("manual drafts and catalog compatibility", () => {
  const evaluate = (parts: Component[]) =>
    compatibilityEngine.evaluate({
      draft: parts.map((part) => ({ part, quantity: 1, locked: false })),
      options: {},
      userEvidence: [],
    });
  it("replaces unlocked primary parts, enforces quantities, and protects locked parts", async () => {
    const cpu = (await demoCatalog.get("demo-cpu-a"))!;
    const alternate = (await demoCatalog.get("demo-cpu-b"))!;
    const ram = (await demoCatalog.get("demo-memory-4"))!;
    const otherRam = (await demoCatalog.get("demo-memory-5"))!;
    const initial = editDraft([], { type: "add", part: cpu }).draft;
    const locked = editDraft(initial, {
      type: "toggle-lock",
      id: cpu.id,
    }).draft;
    expect(editDraft(locked, { type: "add", part: alternate }).error).toMatch(
      /Unlock/,
    );
    expect(editDraft(locked, { type: "remove", id: cpu.id }).error).toMatch(
      /Unlock/,
    );
    const replaced = editDraft(initial, { type: "add", part: alternate }).draft;
    expect(replaced.map(({ part }) => part.id)).toEqual([alternate.id]);
    const withMemory = editDraft(
      editDraft(replaced, { type: "add", part: ram }).draft,
      { type: "add", part: otherRam },
    ).draft;
    expect(
      editDraft(withMemory, { type: "quantity", id: ram.id, quantity: 8 })
        .error,
    ).toBeTruthy();
    expect(
      editDraft(withMemory, { type: "quantity", id: ram.id, quantity: 1.5 })
        .error,
    ).toBeTruthy();
    expect(editDraft(withMemory, { type: "add", part: ram }).draft).toBe(
      withMemory,
    );
    expect(draftSchema.safeParse([...withMemory, withMemory[0]]).success).toBe(
      false,
    );
  });

  it("reports socket and DDR mismatches and withholds GPU clearance without evidence", async () => {
    const ids = ["demo-cpu-b", "demo-board-a", "demo-memory-4", "demo-gpu"];
    const parts = (
      await Promise.all(ids.map((id) => demoCatalog.get(id)))
    ).flatMap((part) => part ?? []);
    const result = evaluate(parts);
    expect(result.overall).toBe("incompatible");
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rule: "cpu-socket", status: "incompatible" }),
        expect.objectContaining({
          rule: "memory-generation",
          status: "incompatible",
        }),
        expect.objectContaining({
          rule: "motherboard-case",
          status: "insufficient-information",
        }),
        expect.objectContaining({
          rule: "gpu-clearance",
          status: "insufficient-information",
        }),
      ]),
    );
  });

  it("distinguishes matches based on reviewed records from fixture matches", async () => {
    const ids = ["demo-board-a", "demo-case", "demo-gpu"];
    const parts = (
      await Promise.all(ids.map((id) => demoCatalog.get(id)))
    ).flatMap((part) => part ?? []);
    const check = (input: typeof parts) =>
      evaluate(input).checks.find(({ rule }) => rule === "gpu-clearance")
        ?.status;
    expect(check(parts)).toBe("warning");
    const verified = parts.map((part) => ({
      ...part,
      source: {
        ...part.source,
        mode: "external" as const,
        verifiedAt: "2026-12-01T00:00:00Z",
      },
    }));
    expect(check(verified)).toBe("verified");
  });
});
