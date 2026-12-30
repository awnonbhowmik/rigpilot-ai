import { createHash } from "node:crypto";
import { z } from "zod";
import { createPostgresCatalog } from "@/features/catalog/model/sql-reader";
import {
  retailerResultSchema,
  type Lookup,
  type RetailerResult,
} from "@/schemas/retailer";
import { RetailerError } from "./errors";
import type { createQuota, PrivateStore } from "./quota";
import { matchesSellerAndRetailer } from "./provider";
import type { ShoppingProvider } from "./serpapi";
import { meetsShippingPolicy } from "./shipping";
import { issueOfferTicket } from "./ticket";

const cachedResults = z.array(retailerResultSchema).max(24);

function cacheKey(owner: string, query: Lookup) {
  const preferences = query.preferences;
  const values = (input: string[]) => [...new Set(input)].sort();
  return createHash("sha256")
    .update(
      JSON.stringify([
        "serpapi-v1",
        owner,
        query.componentId,
        preferences.deliveryZip ?? null,
        values(preferences.allowedRetailers),
        values(preferences.excludedRetailers),
        values(preferences.conditions),
        preferences.allowMarketplace,
        preferences.requireFreeHomeDelivery,
        preferences.maxShippingCents ?? null,
        values(preferences.memberships),
        query.maxPriceCents ?? null,
      ]),
    )
    .digest("hex");
}

function visibleOffers(input: RetailerResult[], query: Lookup) {
  return input.filter(
    (offer) =>
      offer.match.status !== "rejected" &&
      matchesSellerAndRetailer(offer, query.preferences) &&
      (query.maxPriceCents === undefined ||
        offer.priceCents <= query.maxPriceCents),
  );
}

export async function searchRetailers(options: {
  owner: string;
  secret: string;
  query: Lookup;
  db: PrivateStore;
  quota: ReturnType<typeof createQuota>;
  provider: ShoppingProvider;
}) {
  const { owner, secret, query, db, quota, provider } = options;
  const part = await createPostgresCatalog(db).get(query.componentId);
  if (part?.source.mode !== "external") throw new RetailerError("missing");
  const key = cacheKey(owner, query);
  const attempt = await quota.open(key, part.id, query.refresh);
  let data: RetailerResult[];
  let reused = false;
  let providerRemaining: number | undefined;
  if ("cached" in attempt) {
    data = cachedResults.parse(attempt.cached);
    reused = true;
  } else {
    try {
      const allowance = await provider.allowance();
      let outbound = 0;
      data = cachedResults.parse(
        await provider.search(
          {
            component: part,
            preferences: query.preferences,
            refresh: query.refresh,
            maxCalls: Math.min(2, allowance),
          },
          async (stage) => {
            await quota.reserve(attempt, stage);
            outbound += 1;
          },
        ),
      );
      providerRemaining = Math.max(0, allowance - outbound);
    } catch (error) {
      await quota
        .finish(
          attempt,
          undefined,
          error instanceof RetailerError && error.code === "upstream-quota",
        )
        .catch(() => undefined);
      throw error;
    }
    await quota.finish(attempt, data);
  }

  const matched = visibleOffers(data, query);
  const now = Date.now();
  const present = (offer: RetailerResult) => {
    const expires = Date.parse(offer.source.expiresAt ?? "");
    const eligible =
      meetsShippingPolicy(offer, query.preferences) &&
      offer.availability !== "out-of-stock" &&
      (offer.match.status === "exact" || offer.match.status === "probable") &&
      expires > now;
    return {
      offer,
      ticket: eligible
        ? issueOfferTicket(offer, owner, secret, now)
        : undefined,
    };
  };
  return {
    reused,
    providerRemaining,
    offers: matched
      .filter((offer) => meetsShippingPolicy(offer, query.preferences))
      .map(present),
    review: query.includeShippingReview
      ? matched
          .filter(
            (offer) =>
              !meetsShippingPolicy(offer, query.preferences) &&
              !["pickup-only", "unavailable"].includes(offer.shippingStatus),
          )
          .map((offer) => ({ offer }))
      : [],
    hiddenByPolicy: data.length - matched.length,
  };
}
