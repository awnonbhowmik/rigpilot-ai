import type { Retailer, UserPreferences } from "@/types/domain";

export const retailers: Retailer[] = [
  { id: "amazon", name: "Amazon" },
  { id: "newegg", name: "Newegg" },
  { id: "best-buy", name: "Best Buy" },
  { id: "walmart", name: "Walmart" },
  { id: "bh-photo", name: "B&H Photo Video" },
  { id: "adorama", name: "Adorama" },
];

export const defaultRetailerPreferences: UserPreferences = {
  allowedRetailers: retailers.map(({ id }) => id),
  excludedRetailers: ["micro-center"],
  conditions: ["new"],
  requireFreeHomeDelivery: false,
  allowMarketplace: false,
  memberships: [],
};
