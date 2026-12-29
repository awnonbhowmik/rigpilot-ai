import type { CatalogView } from "@/schemas/catalog";
import type { CatalogProvider } from "./provider";

export class CatalogUnavailableError extends Error {
  constructor() {
    super("Hardware catalog is temporarily unavailable");
  }
}

export function selectCatalog(
  view: CatalogView,
  backend: "sample" | "demo" | "postgres",
  providers: {
    sample: CatalogProvider;
    demo: CatalogProvider;
    postgres: () => CatalogProvider;
  },
) {
  if (view === "demo" || backend === "demo") return providers.demo;
  return backend === "sample" ? providers.sample : providers.postgres();
}

export function guardCatalog(
  provider: CatalogProvider,
  now = Date.now,
): CatalogProvider {
  const cache = new Map<string, { until: number; value: Promise<unknown> }>();
  let starts: number[] = [];
  const interval = 60_000;
  const ttl = 300_000;
  const capacity = 256;
  const maxRequests = 60;
  const maxPending = 8;
  let pending = 0;

  async function read<T>(key: string, load: () => Promise<T>): Promise<T> {
    const current = now();
    const existing = cache.get(key);
    if (existing && existing.until > current)
      return existing.value as Promise<T>;
    cache.delete(key);
    starts = starts.filter((start) => current - start < interval);
    if (pending >= maxPending || starts.length >= maxRequests)
      throw new CatalogUnavailableError();
    if (cache.size >= capacity) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    starts.push(current);
    pending += 1;
    const value = Promise.resolve()
      .then(load)
      .catch(() => {
        if (cache.get(key)?.value === value) cache.delete(key);
        throw new CatalogUnavailableError();
      })
      .finally(() => {
        pending -= 1;
      });
    cache.set(key, { until: current + ttl, value });
    return value;
  }
  return {
    id: provider.id,
    browse: (query) =>
      read(`browse:${JSON.stringify(query)}`, () => provider.browse(query)),
    get: (id) => read(`get:${id}`, () => provider.get(id)),
    search: (query) =>
      read(`search:${JSON.stringify(query)}`, () => provider.search(query)),
    getBenchmarks: (id) =>
      read(`benchmarks:${id}`, () => provider.getBenchmarks(id)),
  };
}
