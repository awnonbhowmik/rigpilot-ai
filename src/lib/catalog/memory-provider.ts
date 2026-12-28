import { componentSchema } from "@/schemas/domain";
import { bundledBenchmarks } from "@/lib/performance/bundled";
import { catalogSearchSchema } from "@/schemas/catalog";
import { normalizeSearch, normalizeSocket, specFilters } from "./categories";
import type { CatalogProvider } from "./provider";

export function createMemoryCatalog(
  id: string,
  rawComponents: unknown[],
): CatalogProvider {
  const components = rawComponents.map((item) => componentSchema.parse(item));
  const byId = new Map(
    components.map((component) => [component.id, component]),
  );
  const browse: CatalogProvider["browse"] = async (raw, signal) => {
    signal?.throwIfAborted();
    const query = catalogSearchSchema.parse(raw);
    const needle = normalizeSearch(query.name);
    const category = components.filter(
      (part) => !query.kind || part.kind === query.kind,
    );
    const manufacturers = [
      ...new Set(category.flatMap((part) => part.manufacturer ?? [])),
    ]
      .sort()
      .slice(0, 50);
    const matches = category.filter((part) => {
      if (
        query.manufacturer &&
        normalizeSearch(part.manufacturer ?? "") !==
          normalizeSearch(query.manufacturer)
      )
        return false;
      if (
        needle &&
        ![
          part.name,
          part.manufacturer,
          part.model,
          ...(part.modelNumbers ?? []),
        ]
          .map((text) => normalizeSearch(text ?? ""))
          .join(" ")
          .includes(needle)
      )
        return false;
      if (!query.kind || !query.spec) return true;
      const spec = specFilters[query.kind];
      const value = Object.getOwnPropertyDescriptor(part, spec.field)
        ?.value as unknown;
      if (spec.type === "minimum")
        return typeof value === "number" && value >= Number(query.spec);
      if (spec.type === "array")
        return (
          Array.isArray(value) &&
          value.some(
            (entry) =>
              typeof entry === "string" &&
              normalizeSocket(entry) === normalizeSocket(query.spec),
          )
        );
      return (
        typeof value === "string" &&
        normalizeSocket(value) === normalizeSocket(query.spec)
      );
    });
    const order = (left: string, right: string) =>
      left < right ? -1 : left > right ? 1 : 0;
    matches.sort((left, right) => {
      const names = order(
        normalizeSearch(left.name),
        normalizeSearch(right.name),
      );
      if (query.sort === "recent") {
        const date =
          Date.parse(right.source.retrievedAt) -
          Date.parse(left.source.retrievedAt);
        if (date) return date;
      }
      if (query.sort === "manufacturer") {
        const manufacturer = order(
          normalizeSearch(left.manufacturer ?? ""),
          normalizeSearch(right.manufacturer ?? ""),
        );
        if (manufacturer) return manufacturer;
      }
      return (
        (query.sort === "name-desc" ? -names : names) ||
        order(left.id, right.id)
      );
    });
    const start = (query.page - 1) * query.pageSize;
    return {
      items: matches.slice(start, start + query.pageSize),
      manufacturers,
      page: query.page,
      hasNext: query.page < 100 && matches.length > start + query.pageSize,
    };
  };
  return {
    id,
    browse,
    async search(query, signal) {
      return (await browse(catalogSearchSchema.parse(query), signal)).items;
    },
    async get(partId, signal) {
      signal?.throwIfAborted();
      return byId.get(partId) ?? null;
    },
    async getBenchmarks(componentId, signal) {
      signal?.throwIfAborted();
      if (id === "demo") return [];
      return (await bundledBenchmarks()).filter(
        (record) => record.componentId === componentId,
      );
    },
  };
}
