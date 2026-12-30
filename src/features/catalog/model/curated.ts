import snapshot from "../../../../public/catalog-data/discovery.json";
import { componentSchema } from "@/schemas/domain";
import { createMemoryCatalog } from "./memory-provider";
import { componentKinds } from "./categories";
import { facetOptions } from "./discovery";
import type { Component } from "@/types/domain";

export const curatedParts = componentSchema.array().parse(snapshot);
export const curatedCatalog = createMemoryCatalog("curated", curatedParts);
export const curatedCounts = Object.fromEntries(
  componentKinds.map((kind) => [
    kind,
    curatedParts.filter((part) => part.kind === kind).length,
  ]),
);
const options = new Map<string, ReturnType<typeof facetOptions>>();
export function curatedFacets(kind?: Component["kind"]) {
  const key = kind ?? "all";
  const current = options.get(key);
  if (current) return current;
  const next = facetOptions(curatedParts, kind);
  options.set(key, next);
  return next;
}
