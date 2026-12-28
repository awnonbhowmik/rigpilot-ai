import { createHash } from "node:crypto";
import { z } from "zod";
import { readLimitedJson } from "@/lib/security/json";
import { retailerResultSchema, type RetailerResult } from "@/schemas/retailer";
import type { Component } from "@/types/domain";
import type { RetailerSearchProvider } from "./provider";
import { RetailerError } from "./errors";
import { matchProduct } from "./matching";
import { classifyShipping, parseUsd } from "./shipping";
import { retailerDestination } from "./urls";

const short = z.string().trim().max(2000);
const storeSchema = z.object({
  name: short.optional(),
  title: short.optional(),
  source: short.optional(),
  link: z.string().max(4000).optional(),
  product_link: z.string().max(4000).optional(),
  price: short.optional(),
  old_price: short.optional(),
  original_price: short.optional(),
  estimated_tax: short.optional(),
  total: short.optional(),
  shipping: short.optional(),
  tag: short.optional(),
  delivery: short.optional(),
  details_and_offers: z.array(short).max(30).optional(),
  second_hand_condition: short.optional(),
  condition: short.optional(),
  immersive_product_page_token: z.string().min(1).max(10000).optional(),
  installment: z.unknown().optional(),
  unit_price: short.optional(),
});

const envelope = z.object({
  search_metadata: z
    .object({ status: short, processed_at: short.optional() })
    .optional(),
  error: short.optional(),
  shopping_results: z.array(z.unknown()).max(150).optional(),
  product_results: z
    .object({
      title: short.optional(),
      stores: z.array(z.unknown()).max(50).optional(),
    })
    .optional(),
});
const account = z.object({
  account_status: short,
  plan_id: short,
  plan_name: short,
  plan_monthly_price: z.number(),
  searches_per_month: z.int().min(0),
  plan_searches_left: z.int().min(0),
  last_hour_searches: z.int().min(0),
  account_rate_limit_per_hour: z.int().positive(),
});
type Store = z.infer<typeof storeSchema>;
type SerpResult = z.infer<typeof envelope>;

export interface ShoppingProvider extends RetailerSearchProvider {
  allowance(): Promise<number>;
}

function storeRows(items: unknown[] | undefined, limit: number) {
  return (items ?? [])
    .slice(0, limit)
    .flatMap((item) => storeSchema.safeParse(item).data ?? []);
}

function conditionFor(value: string, title: string) {
  if (/\b(?:refurbished|renewed|reconditioned)\b/i.test(`${value} ${title}`))
    return "refurbished";
  if (/\b(?:used|pre-owned|open box)\b/i.test(`${value} ${title}`))
    return "used";
  return /^(?:brand )?new$/i.test(value.trim()) ? "new" : "unknown";
}

function normalizeStore(
  store: Store,
  part: Component,
  checked: Date,
  observed: string,
  sharedTitle?: string,
) {
  const destination = retailerDestination(store.link ?? store.product_link);
  const title = (store.title ?? sharedTitle)?.trim().slice(0, 160);
  const price = parseUsd(store.price);
  if (!destination || !title || !price || store.installment || store.unit_price)
    return null;
  const match = matchProduct(part, title);
  if (!store.title && match.status === "exact") {
    match.status = "probable";
    match.evidence.push(
      "The retailer did not provide a listing-specific title.",
    );
  }
  const details = [
    store.delivery,
    store.shipping,
    store.tag,
    ...(store.details_and_offers ?? []),
  ]
    .filter(Boolean)
    .join(" · ");
  const shipping = classifyShipping(details);
  const providerShipping = parseUsd(store.shipping?.replace(/^\s*\+\s*/, ""));
  if (shipping.shippingStatus === "unknown" && providerShipping !== undefined) {
    shipping.shippingStatus =
      providerShipping === 0 ? "conditional-free" : "paid";
    shipping.quotedShippingCents = providerShipping;
  }
  const reportedSeller = /(?:sold by|seller:)\s*([^·|]+)/i
    .exec([store.name, store.source, details].filter(Boolean).join(" · "))?.[1]
    ?.trim()
    .slice(0, 160);
  const retailer = destination.id.replace(/-/g, "");
  const namedMarketplace = /(?:-|–)\s*(?:seller|marketplace)\s*$/i.test(
    store.name ?? store.source ?? "",
  );
  const firstPartyName = (reportedSeller ?? "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/^bhphotovideo$/, "bhphoto");
  const marketplace =
    namedMarketplace ||
    (reportedSeller &&
      firstPartyName !== retailer &&
      firstPartyName !== retailer + "com")
      ? true
      : reportedSeller
        ? false
        : null;
  const availability = /\bout of stock\b/i.test(details)
    ? "out-of-stock"
    : /\bin stock\b/i.test(details)
      ? "in-stock"
      : "unknown";
  const condition = conditionFor(
    store.second_hand_condition ?? store.condition ?? "",
    title,
  );
  const original = parseUsd(store.old_price ?? store.original_price);
  const hash = createHash("sha256")
    .update(
      JSON.stringify([
        part.id,
        destination.url,
        price,
        reportedSeller,
        condition,
      ]),
    )
    .digest("hex")
    .slice(0, 32);
  return (
    retailerResultSchema.safeParse({
      id: `serp-${hash}`,
      title,
      componentId: part.id,
      priceCents: price,
      currency: "USD",
      retailerId: destination.id,
      ...shipping,
      membership:
        /\b(?:with|for)\s+((?:Amazon )?Prime|Walmart\+|Best Buy Plus)\b/i.exec(
          details,
        )?.[1],
      shippingCents: null,
      homeDelivery: shipping.shippingStatus === "pickup-only" ? false : null,
      seller: reportedSeller,
      marketplace,
      condition,
      availability,
      url: destination.url,
      quotedTaxCents: parseUsd(store.estimated_tax?.replace(/^\s*\+\s*/, "")),
      quotedTotalCents: parseUsd(store.total),
      deliveryEstimate: store.delivery?.slice(0, 100),
      originalPriceCents: original,
      discountCents:
        original && original > price ? original - price : undefined,
      match,
      source: {
        mode: "external",
        provider: "serpapi-google-shopping",
        reference: hash,
        retrievedAt: observed,
        expiresAt: new Date(
          Math.min(checked.valueOf(), Date.parse(observed)) + 30 * 60_000,
        ).toISOString(),
      },
    }).data ?? null
  );
}

function checkedAt(metadata: SerpResult["search_metadata"], now: Date) {
  const input = metadata?.processed_at;
  const stamp = input?.replace(" UTC", "Z").replace(" ", "T");
  if (
    stamp &&
    z.iso.datetime({ offset: true }).safeParse(stamp).success &&
    Date.parse(stamp) <= now.valueOf()
  )
    return stamp;
  return now.toISOString();
}

export function createSerpApiProvider(
  key: string,
  limit: number,
  request: typeof fetch = fetch,
  now = () => new Date(),
): ShoppingProvider {
  async function load(
    path: "/search.json" | "/account.json",
    fields: Record<string, string>,
  ) {
    const url = new URL(path, "https://serpapi.com");
    url.search = new URLSearchParams({ ...fields, api_key: key }).toString();
    try {
      const response = await request(url, {
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(6500),
        headers: { Accept: "application/json" },
      });
      if (response.status === 429) throw new RetailerError("upstream-quota");
      if (!response.ok) throw new RetailerError("provider");
      return await readLimitedJson(response, 2 * 1024 * 1024);
    } catch (error) {
      if (error instanceof RetailerError) throw error;
      if (
        error instanceof Error &&
        ["TimeoutError", "AbortError"].includes(error.name)
      )
        throw new RetailerError("timeout");
      throw new RetailerError("provider");
    }
  }

  async function results(params: Record<string, string>) {
    const parsed = envelope.safeParse(await load("/search.json", params));
    if (!parsed.success || !parsed.data.search_metadata)
      throw new RetailerError("provider");
    if (
      parsed.data.error &&
      !/hasn.t returned any results|no results found/i.test(parsed.data.error)
    ) {
      throw new RetailerError("provider");
    }
    if (
      !/^(?:success|cached)$/i.test(parsed.data.search_metadata.status) &&
      !parsed.data.error
    )
      throw new RetailerError("provider");
    return parsed.data;
  }

  return {
    id: "serpapi",
    async allowance() {
      const parsed = account.safeParse(await load("/account.json", {}));
      if (!parsed.success) throw new RetailerError("provider");
      const current = parsed.data;
      if (
        current.account_status.toLowerCase() !== "active" ||
        (!/^free(?: plan)?$/i.test(current.plan_id) &&
          !/^free(?: plan)?$/i.test(current.plan_name)) ||
        current.plan_monthly_price !== 0 ||
        current.searches_per_month <= 0 ||
        current.searches_per_month > 250
      )
        throw new RetailerError("plan");
      const remaining = Math.min(
        current.plan_searches_left,
        current.account_rate_limit_per_hour - current.last_hour_searches,
      );
      if (remaining <= 0) throw new RetailerError("upstream-quota");
      return remaining;
    },
    async search(input, reserve) {
      const { component, preferences, refresh, maxCalls } = input;
      const noCache: Record<string, string> = refresh
        ? { no_cache: "true" }
        : {};
      await reserve("shopping");
      const shopping = await results({
        engine: "google_shopping",
        q: component.name,
        gl: "us",
        hl: "en",
        ...(preferences.deliveryZip
          ? { location: `${preferences.deliveryZip}, United States` }
          : {}),
        ...noCache,
      });
      const timestamp = now();
      const rows = storeRows(shopping.shopping_results, limit);
      const extracted = rows.flatMap(
        (row) =>
          normalizeStore(
            row,
            component,
            timestamp,
            checkedAt(shopping.search_metadata, timestamp),
          ) ?? [],
      );
      const candidate =
        rows.find(
          (row) =>
            row.title &&
            row.immersive_product_page_token &&
            matchProduct(component, row.title).status === "exact",
        ) ??
        rows.find(
          (row) =>
            row.title &&
            row.immersive_product_page_token &&
            matchProduct(component, row.title).status === "probable",
        );
      if (candidate?.immersive_product_page_token && maxCalls > 1) {
        try {
          await reserve("product");
        } catch (error) {
          if (
            !(error instanceof RetailerError) ||
            error.code !== "quota" ||
            !extracted.length
          )
            throw error;
          return deduplicate(extracted).slice(0, limit);
        }
        const product = await results({
          engine: "google_immersive_product",
          page_token: candidate.immersive_product_page_token,
          more_stores: "1",
          ...noCache,
        });
        const productTime = now();
        for (const row of storeRows(product.product_results?.stores, limit)) {
          const offer = normalizeStore(
            row,
            component,
            productTime,
            checkedAt(product.search_metadata, productTime),
            product.product_results?.title ?? candidate.title,
          );
          if (offer) extracted.push(offer);
        }
      }
      return deduplicate(extracted).slice(0, limit);
    },
  };
}

export function deduplicate(offers: RetailerResult[]) {
  const byId = new Map<string, RetailerResult>();
  for (const offer of offers) {
    const previous = byId.get(offer.id);
    if (
      !previous ||
      (previous.match.status !== "exact" && offer.match.status === "exact") ||
      (previous.match.status === offer.match.status &&
        offer.source.retrievedAt > previous.source.retrievedAt)
    )
      byId.set(offer.id, offer);
  }
  return [...byId.values()];
}
