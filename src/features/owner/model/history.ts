import type { RetailerResult } from "@/schemas/retailer";
import { matchesSellerAndRetailer } from "@/lib/retailers/provider";
import { knownShipping, meetsShippingPolicy } from "@/lib/retailers/shipping";
import { purchaseBalance } from "./accounting";
import {
  componentOf,
  type SavedAdjustment,
  type SavedObservation,
  type SavedPurchase,
  type WatchData,
} from "./model";

const day = 86_400_000;
export function variantKey(part: WatchData["component"]) {
  return JSON.stringify([
    part.id,
    part.manufacturer?.toLowerCase() ?? "",
    part.model?.toLowerCase() ?? "",
    [...(part.modelNumbers ?? [])].map((value) => value.toLowerCase()).sort(),
  ]);
}
export function watchPolicy(data: WatchData) {
  return {
    ...data.policy,
    excludedRetailers: [
      ...new Set([...data.policy.excludedRetailers, "micro-center"]),
    ],
  };
}

export type PricePoint = {
  id: string;
  retailerId: string;
  seller?: string;
  condition: string;
  observedAt: string;
  itemCents: number;
  shippingCents: number | null;
  source: "owner" | "purchase";
  shipping: string;
  availability: string;
  verification?: "owner-recorded" | "owner-checked";
  deliveryZip?: string;
  url?: string;
  marketplace: boolean | null;
};

export function pointsFor(
  watch: WatchData,
  observations: SavedObservation[],
  purchases: SavedPurchase[],
): PricePoint[] {
  const key = variantKey(watch.component);
  const manual = observations
    .filter(({ data }) => variantKey(data.component) === key)
    .map(({ id, data }) => ({ ...data, id }));
  const paid = purchases.flatMap(({ id, data }) => {
    const part = componentOf(data.hardware);
    if (!part || variantKey(part) !== key || data.status === "planned")
      return [];
    return [
      {
        id,
        observedAt: data.purchasedOn + "T00:00:00Z",
        source: "purchase" as const,
        retailerId: data.retailerId,
        seller: data.seller,
        condition: data.condition,
        itemCents: Math.max(
          0,
          Math.floor(
            (data.unitPriceCents * data.quantity - data.discountCents) /
              data.quantity,
          ),
        ),
        shippingCents: Math.ceil((data.shippingCents ?? 0) / data.quantity),
        shipping: "purchase receipt",
        availability: "purchased",
        url: data.url,
        marketplace: null,
      },
    ];
  });
  return [...manual, ...paid].sort(
    (a, b) =>
      Date.parse(b.observedAt) - Date.parse(a.observedAt) ||
      a.id.localeCompare(b.id),
  );
}
export type PriceIdentity = Pick<
  PricePoint,
  "id" | "retailerId" | "condition" | "seller" | "marketplace"
>;
export const priceSeriesKey = (point: PriceIdentity) =>
  JSON.stringify([
    point.retailerId,
    point.condition === "unknown" ? point.id : point.condition,
    point.seller?.normalize("NFKC").trim().toLowerCase() ||
      (point.marketplace === false ? point.retailerId : point.id),
    point.marketplace,
  ]);
export function seriesStats(
  points: PricePoint[],
  at: number,
  days: number,
  key: string,
) {
  const series = points.filter(
    (point) =>
      priceSeriesKey(point) === key &&
      Date.parse(point.observedAt) <= at &&
      (days === 0 || Date.parse(point.observedAt) >= at - days * day),
  );
  const ordered = series
    .map(({ itemCents }) => itemCents)
    .sort((a, b) => a - b);
  const count = ordered.length;
  return {
    series,
    count,
    highest: ordered.at(-1),
    lowest: ordered[0],
    latest: series[0]?.itemCents,
    median: count
      ? Math.round(
          (ordered[Math.floor((count - 1) / 2)] +
            ordered[Math.floor(count / 2)]) /
            2,
        )
      : undefined,
  };
}

export function evaluatePoint(
  watch: WatchData,
  point: PricePoint | undefined,
  at: number,
) {
  if (!point) return "Insufficient evidence";
  const policy = watchPolicy(watch);
  if (point.source === "purchase") return "Purchase recorded";
  if (
    !policy.allowedRetailers.includes(point.retailerId) ||
    policy.excludedRetailers.includes(point.retailerId) ||
    !policy.conditions.some((condition) => condition === point.condition) ||
    (!policy.allowMarketplace && point.marketplace !== false)
  )
    return "Outside watch preferences";
  if (
    at - Date.parse(point.observedAt) > day ||
    Date.parse(point.observedAt) > at
  )
    return "Price refresh needed";
  if (point.availability === "out-of-stock") return "Not currently available";
  if (point.availability !== "in-stock")
    return "Availability confirmation required";
  if (watch.maxItemCents !== undefined && point.itemCents > watch.maxItemCents)
    return "Above item price maximum";
  if (point.shippingCents === null || point.shipping === "pickup-only")
    return "Shipping verification required";
  const knownZip =
    !policy.deliveryZip || policy.deliveryZip === point.deliveryZip;
  if (
    (policy.requireFreeHomeDelivery &&
      !(
        policy.deliveryZip &&
        knownZip &&
        point.shipping === "confirmed-free"
      )) ||
    ((watch.maxDeliveredCents !== undefined ||
      policy.maxShippingCents !== undefined) &&
      (!knownZip || point.shippingCents === null))
  )
    return "Shipping verification required";
  if (
    point.shippingCents !== null &&
    ((watch.maxDeliveredCents !== undefined &&
      point.itemCents + point.shippingCents > watch.maxDeliveredCents) ||
      (policy.maxShippingCents !== undefined &&
        point.shippingCents > policy.maxShippingCents))
  )
    return "Above delivered-cost limit";
  if (watch.targetCents === undefined) return "Current price recorded";
  return point.itemCents <= watch.targetCents ? "Meets target" : "Above target";
}

export function evaluateLiveOffer(
  watch: WatchData,
  offer: RetailerResult,
  at: number,
) {
  const preferences = watchPolicy(watch);
  if (
    offer.componentId !== watch.component.id ||
    offer.match.status !== "exact" ||
    !matchesSellerAndRetailer(offer, preferences)
  )
    return "Exact eligible product needs confirmation";
  if (Date.parse(offer.source.expiresAt ?? "") <= at || !offer.source.expiresAt)
    return "Price refresh needed";
  if (offer.availability !== "in-stock")
    return offer.availability === "out-of-stock"
      ? "Not currently available"
      : "Availability confirmation required";
  if (watch.maxItemCents !== undefined && offer.priceCents > watch.maxItemCents)
    return "Above item price maximum";
  const shipping =
    offer.minimumOrderCents === undefined &&
    (!offer.membership || preferences.memberships.includes(offer.membership))
      ? knownShipping(offer, preferences)
      : null;
  if (!meetsShippingPolicy(offer, preferences) || shipping === null)
    return "Shipping verification required";
  if (
    watch.maxDeliveredCents !== undefined &&
    offer.priceCents + shipping > watch.maxDeliveredCents
  )
    return "Above delivered-cost limit";
  return watch.targetCents === undefined
    ? "Eligible recorded offer"
    : offer.priceCents <= watch.targetCents
      ? "Meets target"
      : "Above target";
}

export function alreadyPurchased(
  watch: WatchData,
  purchases: SavedPurchase[],
  adjustments: SavedAdjustment[],
) {
  return purchases.some((item) => {
    const part = componentOf(item.data.hardware);
    return (
      item.data.status !== "planned" &&
      part &&
      variantKey(part) === variantKey(watch.component) &&
      !!item.data.buildId &&
      watch.buildIds.includes(item.data.buildId) &&
      purchaseBalance(item, adjustments).remainingUnits > 0
    );
  });
}

export function compareLiveHistory(
  watch: WatchData,
  live: RetailerResult,
  points: PricePoint[],
  at: number,
) {
  if (live.componentId !== watch.component.id || live.match.status !== "exact")
    return undefined;
  const selection = seriesStats(points, at, 90, priceSeriesKey(live));
  if (
    selection.count < 3 ||
    selection.lowest === undefined ||
    selection.median === undefined
  )
    return "Limited comparable 90-day history";
  if (live.priceCents < selection.lowest)
    return "Below every comparable observation in the displayed 90-day period";
  if (live.priceCents === selection.lowest)
    return "Matches the lowest comparable 90-day observation";
  return live.priceCents < selection.median
    ? "Below the comparable 90-day median"
    : "At or above the comparable 90-day median";
}
