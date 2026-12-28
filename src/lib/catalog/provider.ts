import type { CatalogPage, CatalogSearch } from "@/schemas/catalog";
import type { Benchmark, Component } from "@/types/domain";

export interface CatalogProvider {
  readonly id: string;
  search(
    query: { name: string; kind?: Component["kind"] },
    signal?: AbortSignal,
  ): Promise<Component[]>;
  getBenchmarks(
    componentId: string,
    signal?: AbortSignal,
  ): Promise<Benchmark[]>;
  browse(query: CatalogSearch, signal?: AbortSignal): Promise<CatalogPage>;
  get(id: string, signal?: AbortSignal): Promise<Component | null>;
}
