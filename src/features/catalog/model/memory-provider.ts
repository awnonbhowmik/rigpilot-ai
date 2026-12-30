import { componentSchema } from "@/schemas/domain";
import { bundledBenchmarks } from "@/features/performance/model/bundled";
import { catalogSearchSchema } from "@/schemas/catalog";
import { normalizeSearch, normalizeSocket, specFilters } from "./categories";
import {
  capacityField,
  facetValue,
  matchesFacets,
  searchRank,
} from "./discovery";
import { catalogCohort } from "./cohorts";
import type { CatalogProvider } from "./provider";
import { groupVariants } from "./variants";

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
    const category = components.filter(
      (part) => !query.kind || part.kind === query.kind,
    );
    const manufacturers = [
      ...new Set(category.flatMap((part) => part.manufacturer ?? [])),
    ]
      .sort()
      .slice(0, 50);
    const ranks = new Map(
      category.map((part) => [
        part.id,
        query.name ? searchRank(part, query.name) : 0,
      ]),
    );
    const matches = category.filter((part) => {
      if (
        query.manufacturer &&
        normalizeSearch(part.manufacturer ?? "") !==
          normalizeSearch(query.manufacturer)
      )
        return false;
      if (ranks.get(part.id)! < 0 || !matchesFacets(part, query.filters))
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
    const cohort =
      query.sort === "benchmark" &&
      (await catalogCohort(query.kind, query.cohort));
    const scores = new Map(
      cohort
        ? cohort.records.map(({ componentId, score }) => [componentId, score])
        : [],
    );
    const ordinal = new Map(components.map(({ id }, index) => [id, index]));
    function numeric(left: unknown, right: unknown, direction = -1) {
      if (typeof left === "number" && typeof right === "number")
        return (left - right) * direction;
      return (
        Number(typeof right === "number") - Number(typeof left === "number")
      );
    }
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
      if (query.sort === "relevance") {
        const rank = ranks.get(right.id)! - ranks.get(left.id)!;
        if (rank || !query.name)
          return rank || ordinal.get(left.id)! - ordinal.get(right.id)!;
      }
      if (query.sort === "release") {
        const diff = numeric(left.releaseYear, right.releaseYear);
        if (diff) return diff;
      }
      if (query.sort === "capacity" && query.kind) {
        const key = capacityField[query.kind];
        if (key) {
          const diff = numeric(facetValue(left, key), facetValue(right, key));
          if (diff) return diff;
        }
      }
      if (cohort) {
        const diff = numeric(
          scores.get(left.id),
          scores.get(right.id),
          cohort.direction === "min" ? 1 : -1,
        );
        if (diff) return diff;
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
    if (query.grouped) {
      const groups = groupVariants(matches);
      const page = groups.slice(start, start + query.pageSize);
      return {
        items: page.map(([part]) => part),
        variants: Object.fromEntries(
          page.flatMap(([part, ...variants]) =>
            variants.length ? [[part.id, variants]] : [],
          ),
        ),
        manufacturers,
        page: query.page,
        hasNext: query.page < 100 && groups.length > start + query.pageSize,
        total: matches.length,
        listingTotal: groups.length,
      };
    }
    return {
      items: matches.slice(start, start + query.pageSize),
      manufacturers,
      page: query.page,
      hasNext: query.page < 100 && matches.length > start + query.pageSize,
      total: matches.length,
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
