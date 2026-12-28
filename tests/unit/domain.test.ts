import { describe, expect, it } from "vitest";
import { demoDeals, demoSource } from "@/config/demo";
import { defaultRetailerPreferences } from "@/config/retailers";
import { matchesRetailerPreferences } from "@/lib/retailers/provider";
import { estimateCost, parseDollarInput } from "@/lib/validation/money";
import { componentSchema, retailerOfferSchema } from "@/schemas/domain";

describe("pricing", () => {
  it("parses dollar input without rounding extra decimal places", () => {
    expect(parseDollarInput(" 1200.9 ")).toBe(120_090);
    expect(parseDollarInput("0.05")).toBe(5);
    expect(parseDollarInput("1.001")).toBeNull();
    expect(parseDollarInput("3e2")).toBeNull();
  });

  it("preserves unknown costs and totals known cents exactly", () => {
    expect(estimateCost(2599, null, 301).totalCents).toBeNull();
    expect(estimateCost(2599, 125, 201).totalCents).toBe(2925);
    expect(() => estimateCost(-50, 0, 0)).toThrow();
  });
});

describe("provider data", () => {
  it("requires provenance and rejects invalid part dimensions", () => {
    expect(
      componentSchema.safeParse({
        id: "part",
        name: "Fixture",
        kind: "gpu",
        source: demoSource,
      }).success,
    ).toBe(true);
    expect(
      componentSchema.safeParse({
        id: "part",
        name: "Fixture",
        kind: "gpu",
        lengthMm: -1,
        source: demoSource,
      }).success,
    ).toBe(false);
    expect(
      componentSchema.safeParse({ id: "part", name: "Fixture", kind: "gpu" })
        .success,
    ).toBe(false);
  });

  it("rejects offer links with unsafe protocols and fractional cents", () => {
    const { offer } = demoDeals[0];
    expect(
      retailerOfferSchema.safeParse({ ...offer, url: "javascript:alert(1)" })
        .success,
    ).toBe(false);
    expect(
      retailerOfferSchema.safeParse({ ...offer, priceCents: 1.01 }).success,
    ).toBe(false);
  });
});

describe("retailer preferences", () => {
  const unknown = demoDeals[0].offer;
  const free = demoDeals[1].offer;
  it("requires known home delivery and price for free delivery", () => {
    const preferences = {
      ...defaultRetailerPreferences,
      requireFreeHomeDelivery: true,
    };
    expect(matchesRetailerPreferences(unknown, preferences)).toBe(false);
    expect(matchesRetailerPreferences(free, preferences)).toBe(true);
    expect(
      matchesRetailerPreferences({ ...free, homeDelivery: null }, preferences),
    ).toBe(false);
  });

  it("checks memberships, ZIP, condition, exclusions, and seller restrictions", () => {
    const memberOffer = {
      ...free,
      membership: "Fixture membership",
      deliveryZip: "75001",
    };
    const preferences = {
      ...defaultRetailerPreferences,
      maxShippingCents: 0,
      deliveryZip: "75001",
      memberships: ["Fixture membership"],
    };
    expect(matchesRetailerPreferences(memberOffer, preferences)).toBe(true);
    expect(
      matchesRetailerPreferences(memberOffer, {
        ...preferences,
        memberships: [],
      }),
    ).toBe(false);
    expect(
      matchesRetailerPreferences(memberOffer, {
        ...preferences,
        deliveryZip: "75002",
      }),
    ).toBe(false);
    expect(
      matchesRetailerPreferences(
        { ...memberOffer, marketplace: null },
        preferences,
      ),
    ).toBe(false);
    expect(
      matchesRetailerPreferences(
        { ...memberOffer, condition: "used" },
        preferences,
      ),
    ).toBe(false);
    expect(
      matchesRetailerPreferences(
        { ...memberOffer, retailerId: "micro-center" },
        preferences,
      ),
    ).toBe(false);
    expect(
      matchesRetailerPreferences(unknown, {
        ...defaultRetailerPreferences,
        maxShippingCents: 500,
      }),
    ).toBe(false);
  });
});
