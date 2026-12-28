import { retailerOfferSchema } from "@/schemas/domain";
import type { Source } from "@/types/domain";

export const demoSource: Source = {
  mode: "demonstration",
  provider: "rigpilot-fixtures",
  reference: "dashboard-v1",
  retrievedAt: "2026-12-01T00:00:00Z",
};
export const demoBuilds = [
  {
    id: "gaming",
    name: "1440p Gaming Rig",
    description: "Gaming · 8 components",
    priceCents: 142850,
    budgetCents: 160000,
    status: "Sample compatible",
    tone: "green",
  },
  {
    id: "development",
    name: "Development Workstation",
    description: "Development · 7 components",
    priceCents: 112000,
    budgetCents: 135000,
    status: "Review needed",
    tone: "amber",
  },
  {
    id: "linux",
    name: "Compact Linux Build",
    description: "Linux · 5 components",
    priceCents: 74000,
    budgetCents: 95000,
    status: "Draft",
    tone: "neutral",
  },
] as const;

export const budgetItems = [
  { label: "Graphics card", cents: 54900, color: "var(--chart-primary)" },
  { label: "Processor", cents: 28900, color: "var(--chart-secondary)" },
  { label: "Other components", cents: 59050, color: "var(--chart-tertiary)" },
] as const;
export const demoBudget = demoBuilds[0];
export const budgetRemaining = demoBudget.budgetCents - demoBudget.priceCents;

type DemoDeal = {
  id: string;
  componentId: string;
  retailerId: string;
  name: string;
  priceCents: number;
  previousPriceCents: number;
  shippingCents: number | null;
  homeDelivery: true | null;
  kind: "gpu" | "storage" | "memory";
};

export const demoDeals = (
  [
    {
      id: "demo-gpu",
      componentId: "sample-gpu",
      retailerId: "newegg",
      name: "Sample 16 GB graphics card",
      priceCents: 42999,
      previousPriceCents: 48999,
      shippingCents: null,
      homeDelivery: null,
      kind: "gpu",
    },
    {
      id: "demo-storage",
      componentId: "sample-storage",
      retailerId: "best-buy",
      name: "Sample 2 TB NVMe SSD",
      priceCents: 10499,
      previousPriceCents: 12999,
      shippingCents: 0,
      homeDelivery: true,
      kind: "storage",
    },
    {
      id: "demo-memory",
      componentId: "sample-memory",
      retailerId: "bh-photo",
      name: "Sample 32 GB DDR5 kit",
      priceCents: 8999,
      previousPriceCents: 10999,
      shippingCents: 799,
      homeDelivery: true,
      kind: "memory",
    },
  ] satisfies DemoDeal[]
).map(({ name, previousPriceCents, kind, ...offer }) => ({
  name,
  previousPriceCents,
  kind,
  offer: retailerOfferSchema.parse({
    ...offer,
    source: demoSource,
    marketplace: false,
    condition: "new",
    currency: "USD",
    availability: "unknown",
  }),
}));
