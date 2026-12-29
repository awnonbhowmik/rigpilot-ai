import { describe, expect, it, vi } from "vitest";
import { defaultRetailerPreferences } from "@/config/retailers";
import { componentSchema } from "@/schemas/domain";
import { createSerpApiProvider } from "@/lib/retailers/serpapi";
import {
  parseUsd,
  classifyShipping,
  meetsShippingPolicy,
} from "@/lib/retailers/shipping";
import { matchProduct } from "@/lib/retailers/matching";
import { matchesSellerAndRetailer } from "@/lib/retailers/provider";
import { retailerDestination } from "@/lib/retailers/urls";
import { manualOffer } from "@/lib/retailers/selections";
import { costBuild } from "@/lib/retailers/build-cost";
import { issueOfferTicket, readOfferTicket } from "@/lib/retailers/ticket";
import dataset from "../../public/catalog-data/sample.json";

const gpu = componentSchema.parse(
  dataset.find(
    (part) => part.id === "opendb-ad2dd5e9-8853-49cb-857e-f1d80e3a5d13",
  ),
);
const input = {
  component: gpu,
  preferences: defaultRetailerPreferences,
  refresh: false,
  maxCalls: 2,
};
const title = "MSI VENTUS 2X OC GeForce RTX 5070 12GB GDDR7 G5070-12V2C";
const product = {
  search_metadata: { status: "Success" },
  product_results: {
    stores: [
      {
        title,
        name: "Amazon.com - Seller",
        link: "https://www.amazon.com/dp/B0CVS2TCWR?smid=123&utm_source=x",
        price: "$549.99",
        details_and_offers: ["Free delivery", "In stock online"],
      },
      {
        title,
        name: "Amazon.com - Seller",
        link: "https://www.amazon.com/dp/B0CVS2TCWR?smid=123",
        price: "$549.99",
      },
      { title, link: "https://www.newegg.com/p/valid-item", price: "C$810.00" },
    ],
  },
};
const shopping = {
  search_metadata: { status: "Success" },
  shopping_results: [
    {
      title,
      product_link: "https://www.google.com/shopping/product/123",
      immersive_product_page_token: "fixture-page-token",
    },
  ],
};
const free = {
  account_status: "Active",
  plan_id: "free",
  plan_name: "Free Plan",
  plan_monthly_price: 0,
  searches_per_month: 250,
  plan_searches_left: 40,
  last_hour_searches: 1,
  account_rate_limit_per_hour: 50,
  api_key: "secret-not-display",
};

describe("matching and shipping evidence", () => {
  it("uses model evidence, handles misleading variants, and withholds name-only matches", () => {
    expect(matchProduct(gpu, title).status).toBe("exact");
    expect(
      matchProduct(gpu, "MSI VENTUS 2X OC GeForce RTX 5070 12GB GDDR7").status,
    ).toBe("probable");
    expect(matchProduct(gpu, title.replace("5070", "5070 Ti")).status).toBe(
      "ambiguous",
    );
    expect(matchProduct(gpu, title.replace("12GB", "16GB")).status).toBe(
      "rejected",
    );
    expect(matchProduct(gpu, `${title} replacement fan`).status).toBe(
      "rejected",
    );
  });

  it("parses USD exactly and rejects unsupported price and redirect links", () => {
    expect(parseUsd("US$1,234.05")).toBe(123405);
    expect(parseUsd("-$1.15")).toBeUndefined();
    expect(parseUsd("C$119.00")).toBeUndefined();
    expect(parseUsd("$1.002")).toBeUndefined();
    expect(
      retailerDestination("https://amazon.com.example.org/dp/B0CVS2TCWR"),
    ).toBeUndefined();
    expect(
      retailerDestination("https://www.amazon.com/gp/redirect.html?u=evil"),
    ).toBeUndefined();
  });

  it("rejects generic free claims and the wrong delivery ZIP under strict rules", () => {
    expect(
      classifyShipping("Free 2-day delivery for orders over $35"),
    ).toMatchObject({
      shippingStatus: "conditional-free",
      minimumOrderCents: 3500,
    });
    expect(classifyShipping("Store pickup only")).toMatchObject({
      shippingStatus: "pickup-only",
    });
    expect(classifyShipping(undefined)).toMatchObject({
      shippingStatus: "unknown",
    });
    const manual = manualOffer(
      {
        componentId: gpu.id,
        retailer: "Best Buy",
        url: "https://www.bestbuy.com/site/example",
        priceCents: 30000,
        shippingCents: 0,
        deliveryZip: "75001",
        condition: "new",
        availability: "unknown",
        checkedAt: "2026-12-01",
        homeDelivery: true,
        marketplace: false,
      },
      new Date("2026-12-02T00:00:00Z"),
    );
    const preferences = {
      ...defaultRetailerPreferences,
      requireFreeHomeDelivery: true,
      deliveryZip: "75001",
    };
    expect(meetsShippingPolicy(manual, preferences)).toBe(false);
    const verified = { ...manual, shippingStatus: "confirmed-free" as const };
    expect(meetsShippingPolicy(verified, preferences)).toBe(true);
    expect(
      meetsShippingPolicy(verified, { ...preferences, deliveryZip: "75002" }),
    ).toBe(false);
    expect(
      matchesSellerAndRetailer(verified, {
        ...preferences,
        excludedRetailers: ["best-buy"],
      }),
    ).toBe(false);
    expect(
      matchesSellerAndRetailer({ ...verified, marketplace: true }, preferences),
    ).toBe(false);
  });
});

describe("SerpApi adapter", () => {
  it("blocks paid accounts, resolves official product links, and counts both calls", async () => {
    const fetchMock = vi.fn(async (url: URL) => {
      expect(url.hostname).toBe("serpapi.com");
      if (url.pathname === "/account.json") return Response.json(free);
      const engine = url.searchParams.get("engine");
      return Response.json(engine === "google_shopping" ? shopping : product);
    });
    const provider = createSerpApiProvider(
      "key-not-returned",
      16,
      fetchMock as typeof fetch,
    );
    expect(await provider.allowance()).toBe(40);
    const reserve = vi.fn(async () => {});
    const found = await provider.search(input, reserve);
    expect(reserve.mock.calls).toEqual([["shopping"], ["product"]]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      priceCents: 54999,
      url: "https://www.amazon.com/dp/B0CVS2TCWR?smid=123",
      marketplace: true,
      condition: "unknown",
      availability: "in-stock",
      shippingStatus: "conditional-free",
      shippingCents: null,
    });
    const paid = createSerpApiProvider(
      "key",
      16,
      vi.fn(async () => Response.json({ ...free, plan_monthly_price: 25 })),
    );
    await expect(paid.allowance()).rejects.toMatchObject({ code: "plan" });
  });

  it("treats timeouts, invalid data and upstream rate limits as sanitized failures", async () => {
    const reserve = vi.fn(async () => {});
    const timeout = createSerpApiProvider(
      "key",
      10,
      vi.fn(async () => {
        throw new DOMException("private URL detail", "TimeoutError");
      }),
    );
    await expect(timeout.search(input, reserve)).rejects.toMatchObject({
      code: "timeout",
    });
    const rate = createSerpApiProvider(
      "key",
      10,
      vi.fn(async () => new Response(null, { status: 429 })),
    );
    await expect(rate.search(input, reserve)).rejects.toMatchObject({
      code: "upstream-quota",
    });
    const malformed = createSerpApiProvider(
      "key",
      10,
      vi.fn(async () => Response.json({ shopping_results: "invalid" })),
    );
    await expect(malformed.search(input, reserve)).rejects.toMatchObject({
      code: "provider",
    });
    expect(reserve).toHaveBeenCalledTimes(3);
  });
});

it("keeps manual prices unverified and separates partial cost, tax and budget", () => {
  const manual = manualOffer(
    {
      componentId: gpu.id,
      retailer: "Example seller",
      priceCents: 1999,
      shippingCents: 125,
      marketplace: false,
      homeDelivery: true,
      condition: "new",
      availability: "unknown",
      checkedAt: "2026-12-01",
    },
    new Date("2026-12-02T00:00:00Z"),
  );
  expect(manual.source.mode).toBe("user");
  const draft = [{ part: gpu, quantity: 1, locked: true }];
  expect(
    costBuild(draft, [manual], defaultRetailerPreferences, 5000, null),
  ).toMatchObject({
    subtotal: 1999,
    knownTotal: 2124,
    total: null,
    remaining: null,
  });
  expect(
    costBuild(draft, [manual], defaultRetailerPreferences, 5000, 825),
  ).toMatchObject({ total: 2289, tax: 165, remaining: 2711 });
  expect(
    costBuild(draft, [], defaultRetailerPreferences, 5000, 825),
  ).toMatchObject({ unpriced: 1, total: null });
});

it("binds the signed short-lived offer ticket to its owner", () => {
  const now = Date.parse("2026-12-02T00:00:00Z");
  const offer = manualOffer(
    {
      componentId: gpu.id,
      retailer: "Sample",
      priceCents: 1999,
      shippingCents: null,
      marketplace: null,
      homeDelivery: false,
      condition: "unknown",
      availability: "unknown",
      checkedAt: "2026-12-01",
    },
    new Date(now),
  );
  offer.source.expiresAt = "2026-12-02T00:15:00Z";
  const signed = issueOfferTicket(offer, "123", "test-secret", now);
  expect(readOfferTicket(signed, "123", "test-secret", now)).toEqual(offer);
  expect(() => readOfferTicket(signed, "456", "test-secret", now)).toThrow();
  expect(() => readOfferTicket(signed, "123", "other-secret", now)).toThrow();
  expect(() =>
    readOfferTicket(signed, "123", "test-secret", now + 601000),
  ).toThrow();
});

it("uses the same provider contract for credential-free demo offers", async () => {
  const { demoRetailers } =
    await import("../../src/lib/retailers/demo-provider");
  const { demoCatalog } =
    await import("../../src/features/catalog/model/demo-provider");
  const part = await demoCatalog.get("demo-storage");
  if (!part) throw new Error("Missing demo component");
  const reserve = vi.fn(async () => {});
  const offers = await demoRetailers.search(
    {
      component: part,
      preferences: defaultRetailerPreferences,
      refresh: false,
      maxCalls: 2,
    },
    reserve,
  );
  expect(offers).toHaveLength(1);
  expect(offers[0]).toMatchObject({
    componentId: part.id,
    source: { mode: "demonstration" },
  });
  expect(reserve).not.toHaveBeenCalled();
});
