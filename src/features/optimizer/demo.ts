import { demoComponents } from "@/features/catalog/model/demo-provider";
import { defaultRetailerPreferences } from "@/config/retailers";
import type { OptimizationInput } from "@/features/optimizer/model/context";
import { retailerResultSchema } from "@/schemas/retailer";

const amounts = {
  cpu: 10_900,
  motherboard: 9_900,
  memory: 7_900,
  gpu: 26_900,
  storage: 6_900,
  psu: 7_500,
  case: 6_500,
  cooling: 3_500,
};
export function demonstrationInput(): OptimizationInput {
  const evaluatedAt = new Date().toISOString();
  return {
    requirements: {
      budgetCents: 80_000,
      notes: "Fictional optimizer demonstration",
      workload: "general",
      operatingSystem: "either",
      lockedComponentIds: [],
      planning: {
        budgetCeilingExclusive: true,
        includesShipping: true,
        includesTax: false,
        objectives: { cost: 50, ram: 30, storage: 20 },
      },
      preferences: defaultRetailerPreferences,
    },
    evaluatedAt,
    draft: [],
    components: demoComponents,
    offers: demoComponents.map((part) => ({
      availableQuantity: 16,
      offer: retailerResultSchema.parse({
        id: `fixture-quote-${part.id}`,
        componentId: part.id,
        title: `Fictional price for ${part.name}`,
        retailerId: "newegg",
        currency: "USD",
        condition: "new",
        priceCents: amounts[part.kind],
        shippingCents: 0,
        taxCents: 0,
        homeDelivery: true,
        marketplace: false,
        shippingStatus: "confirmed-free",
        match: {
          status: "exact",
          evidence: ["Fictional demonstration fixture."],
        },
        availability: "in-stock",
        source: {
          provider: "fixture",
          reference: part.id,
          mode: "demonstration",
          retrievedAt: evaluatedAt,
        },
      }),
    })),
  };
}
