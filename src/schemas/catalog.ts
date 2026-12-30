import { z } from "zod";
import {
  componentKinds,
  specFilters,
} from "@/features/catalog/model/categories";
import { componentSchema } from "./domain";
import { facetsFor } from "@/features/catalog/model/discovery";

export const catalogIdSchema = z.string().regex(/^[a-z0-9-]{1,120}$/);
export const catalogViewSchema = z.enum(["hardware", "demo", "optimizer"]);
const bound = z.coerce.number().finite().min(0).max(10_000_000);
const facetSelection = z.object({
  values: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
  min: bound.optional(),
  max: bound.optional(),
});
export const catalogSearchSchema = z
  .object({
    name: z.string().trim().max(80).default(""),
    manufacturer: z.string().trim().max(80).default(""),
    kind: z.enum(componentKinds).optional(),
    spec: z.string().trim().max(60).default(""),
    page: z.coerce.number().int().min(1).max(100).default(1),
    pageSize: z.coerce.number().int().min(1).max(24).default(12),
    sort: z
      .enum([
        "name",
        "name-desc",
        "manufacturer",
        "recent",
        "relevance",
        "release",
        "capacity",
        "benchmark",
      ])
      .default("name"),
    source: catalogViewSchema.default("hardware"),
    filters: z.record(z.string(), facetSelection).default({}),
    layout: z.enum(["grid", "list"]).default("grid"),
    grouped: z.boolean().optional(),
    pick: z.enum(["add", "replace"]).optional(),
    replace: catalogIdSchema.optional(),
    cohort: z
      .string()
      .regex(/^[a-z0-9-]{1,60}$/)
      .optional(),
  })
  .superRefine((input, context) => {
    if (
      input.pick &&
      (!input.kind || (input.pick === "replace" && !input.replace))
    )
      context.addIssue({
        code: "custom",
        message: "Choose the builder category and exact replacement row.",
        path: ["pick"],
      });
    const fields = facetsFor(input.kind);
    const invalid = Object.entries(input.filters).some(([key, value]) => {
      const spec = fields.find((field) => field.key === key);
      if (!spec) return true;
      if (spec.type === "number")
        return (
          !!value.values?.length || (value.min ?? 0) > (value.max ?? Infinity)
        );
      return (
        value.min !== undefined ||
        value.max !== undefined ||
        (spec.type === "boolean" &&
          (value.values ?? []).some(
            (item) => !["true", "false"].includes(item),
          ))
      );
    });
    if (invalid)
      context.addIssue({
        code: "custom",
        message:
          "Use a valid facet or numeric range for the selected category.",
        path: ["filters"],
      });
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
  total: z.number().int().nonnegative().optional(),
  listingTotal: z.number().int().nonnegative().optional(),
  variants: z.record(catalogIdSchema, z.array(componentSchema)).optional(),
  fallback: z.boolean().optional(),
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
    "layout",
    "pick",
    "replace",
    "cohort",
  ];
  const facetKeys = /^(f|min|max)-([A-Za-z][A-Za-z0-9]*)$/;
  if (
    [...params.keys()].some(
      (key) => !keys.includes(key) && !facetKeys.test(key),
    ) ||
    params.size > 80 ||
    [...new Set(params.keys())].some(
      (key) => !key.startsWith("f-") && params.getAll(key).length > 1,
    )
  ) {
    return catalogSearchSchema.safeParse(null);
  }
  const entries = Object.fromEntries(
    keys.flatMap((key) => {
      const value = params.get(key);
      return value ? [[key, value]] : [];
    }),
  );
  const filters: Record<string, z.input<typeof facetSelection>> = Object.create(
    null,
  );
  for (const name of new Set(params.keys())) {
    const match = facetKeys.exec(name);
    const value = params.get(name);
    if (!match || !value) continue;
    const [, type, field] = match;
    const selection = (filters[field] ??= {});
    if (type === "f")
      selection.values = [...new Set(params.getAll(name).filter(Boolean))];
    else if (type === "min") selection.min = value;
    else selection.max = value;
  }
  return catalogSearchSchema.safeParse({
    ...entries,
    layout: entries.layout ?? (entries.pick && entries.kind ? "list" : "grid"),
    filters,
  });
}
