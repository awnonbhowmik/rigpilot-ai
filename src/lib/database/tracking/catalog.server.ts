import "server-only";
import { catalogFor } from "@/features/catalog/model/catalog.server";
import { catalogIdSchema } from "@/schemas/catalog";

export async function trackingPart(value: string | string[] | undefined) {
  const checked = catalogIdSchema.safeParse(value);
  if (!checked.success) return undefined;
  return (
    (await catalogFor("optimizer").get(checked.data)) ??
    (await catalogFor("hardware")
      .get(checked.data)
      .catch(() => null)) ??
    undefined
  );
}
