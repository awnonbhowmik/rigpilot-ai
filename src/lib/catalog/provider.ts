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
}
