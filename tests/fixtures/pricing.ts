import type { RetailerResult } from "@/schemas/retailer";

export const checkedQuote = (
  componentId: string,
  priceCents: number,
  retrievedAt: string,
): RetailerResult => ({
  id: `fixture-${componentId}`,
  componentId,
  title: "Synthetic pricing input",
  retailerId: "newegg",
  seller: "Newegg",
  condition: "new",
  availability: "in-stock",
  marketplace: false,
  currency: "USD",
  priceCents,
  homeDelivery: true,
  shippingCents: 0,
  shippingStatus: "confirmed-free",
  deliveryZip: "60601",
  taxCents: 400,
  match: { status: "exact", evidence: [] },
  source: {
    mode: "user",
    provider: "synthetic-test",
    reference: "fixture",
    retrievedAt,
  },
});
