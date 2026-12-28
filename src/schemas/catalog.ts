import { z } from "zod";
import { componentKinds, specFilters } from "@/lib/catalog/categories";
import { componentSchema } from "./domain";

export const catalogIdSchema = z.string().regex(/^[a-z0-9-]{1,120}$/);
export const catalogViewSchema = z.enum(["hardware", "demo", "optimizer"]);
export const catalogSearchSchema = z
  .object({
    name: z.string().trim().max(80).default(""),
    manufacturer: z.string().trim().max(80).default(""),
    kind: z.enum(componentKinds).optional(),
    spec: z.string().trim().max(60).default(""),
    page: z.coerce.number().int().min(1).max(100).default(1),
    pageSize: z.coerce.number().int().min(1).max(24).default(12),
    sort: z
      .enum(["name", "name-desc", "manufacturer", "recent"])
      .default("name"),
    source: catalogViewSchema.default("hardware"),
  })
  .superRefine((input, context) => {
    if (
      input.spec &&
      (!input.kind ||
        (specFilters[input.kind].type === "minimum" &&
          !/^(?:\d{1,7})(?:\.\d{1,2})?$/.test(input.spec)))
    ) {
      context.addIssue({
        code: "custom",
        message: "Use a valid specification filter for the selected category.",
        path: ["spec"],
      });
    }
  });

export const catalogPageSchema = z.object({
  items: z.array(componentSchema).max(24),
  manufacturers: z.array(z.string()).max(50),
  page: z.number().int().positive(),
  hasNext: z.boolean(),
});
export type CatalogView = z.infer<typeof catalogViewSchema>;
export type CatalogSearch = z.infer<typeof catalogSearchSchema>;
export type CatalogPage = z.infer<typeof catalogPageSchema>;

export function parseCatalogSearch(params: URLSearchParams) {
  const keys = [
    "name",
    "manufacturer",
    "kind",
    "spec",
    "page",
    "pageSize",
    "sort",
    "source",
  ];
  if (
    [...params.keys()].some((key) => !keys.includes(key)) ||
    params.size > keys.length ||
    keys.some((key) => params.getAll(key).length > 1)
  ) {
    return catalogSearchSchema.safeParse(null);
  }
  return catalogSearchSchema.safeParse(
    Object.fromEntries(
      keys.flatMap((key) => {
        const value = params.get(key);
        return value ? [[key, value]] : [];
      }),
    ),
  );
}
