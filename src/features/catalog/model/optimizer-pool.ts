import { createMemoryCatalog } from "./memory-provider";
import { componentSchema } from "@/schemas/domain";
import snapshot from "../../../../public/catalog-data/optimizer.json";

export const optimizerParts = componentSchema.array().parse(snapshot);
export const optimizerCatalog = createMemoryCatalog(
  "optimizer-pool",
  optimizerParts,
);
