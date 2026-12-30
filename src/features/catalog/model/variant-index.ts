import { curatedParts } from "./curated";
import { groupVariants, variantFamily } from "./variants";

const families = groupVariants(curatedParts).filter(
  (family) => family.length > 1,
);

export const curatedVariantKeys = Object.fromEntries(
  families.flatMap((family) =>
    family.map((part) => [part.id, variantFamily(part)!.key]),
  ),
);

const byId = new Map(
  families.flatMap((family) => family.map(({ id }) => [id, family] as const)),
);

export const curatedVariants = (id: string) => byId.get(id);
