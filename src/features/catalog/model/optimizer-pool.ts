import { componentSchema } from "@/schemas/domain";
import snapshot from "../../../../public/catalog-data/optimizer.json";

export const optimizerParts = componentSchema.array().parse(snapshot);
