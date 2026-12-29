import { centsSchema, costEstimateSchema } from "@/schemas/domain";
import type { CostEstimate } from "@/types/domain";

export function parseDollarInput(value: string) {
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const result = centsSchema.safeParse(
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")),
  );
  return result.success ? result.data : null;
}

export function estimateCost(
  subtotal: number,
  shipping: number | null,
  estimatedTax: number | null,
): CostEstimate {
  const subtotalCents = centsSchema.parse(subtotal);
  const shippingCents = centsSchema.nullable().parse(shipping);
  const estimatedTaxCents = centsSchema.nullable().parse(estimatedTax);
  return costEstimateSchema.parse({
    currency: "USD",
    subtotalCents,
    shippingCents,
    estimatedTaxCents,
    totalCents:
      shippingCents === null || estimatedTaxCents === null
        ? null
        : subtotalCents + shippingCents + estimatedTaxCents,
  });
}

export function formatCents(cents: number, wholeDollars = false) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: wholeDollars ? 0 : 2,
  }).format(cents / 100);
}

export function sumKnownCents(values: readonly (number | null)[]) {
  return values.reduce<number | null>(
    (total, value) => (total === null || value === null ? null : total + value),
    0,
  );
}
