import { demoDeals } from "@/config/demo";
import { retailerResultSchema } from "@/schemas/retailer";
import type { UserPreferences } from "@/types/domain";
import {
  matchesRetailerPreferences,
  type RetailerSearchProvider,
} from "./provider";

export function browseDemoDeals(preferences: UserPreferences) {
  return demoDeals.filter(({ offer }) =>
    matchesRetailerPreferences(offer, preferences),
  );
}

const demoComponentIds: Record<string, string> = {
  "demo-gpu": "sample-gpu",
  "demo-storage": "sample-storage",
  "demo-memory-5": "sample-memory",
};

export const demoRetailers: RetailerSearchProvider = {
  id: "demonstration",
  async search({ component, preferences }) {
    return browseDemoDeals(preferences)
      .filter(
        ({ offer }) =>
          offer.componentId ===
          (demoComponentIds[component.id] ?? component.id),
      )
      .map(({ offer, name, previousPriceCents }) =>
        retailerResultSchema.parse({
          ...offer,
          componentId: component.id,
          title: name,
          originalPriceCents: previousPriceCents,
          shippingStatus:
            offer.shippingCents === null
              ? "unknown"
              : offer.shippingCents === 0
                ? "confirmed-free"
                : "paid",
          match: {
            status: "exact",
            evidence: ["Matches the fictional demo component ID."],
          },
        }),
      );
  },
};
