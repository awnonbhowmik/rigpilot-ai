import type { Component, UserPreferences } from "@/types/domain";
import type { DetailedOptimization } from "./result";
import type { OwnerSettings } from "@/components/retailers/client";

export const worstCasePerLookup = 2;
export const maxApprovedLookups = 4;
export const priceable = (id: string) => /^opendb-[a-f0-9-]{36}$/.test(id);

export function plannedPrices(result: DetailedOptimization) {
  const parts = new Map<
    string,
    { part: Component; occurrences: number; reason: string; refresh: boolean }
  >();
  for (const build of result.candidates)
    for (const line of build.purchases) {
      if (!line.purchase || !priceable(line.componentId)) continue;
      const entry = build.draft.find(
        ({ part }) => part.id === line.componentId,
      );
      if (!entry) continue;
      const refresh = !!line.offer && line.offerClass !== "availability-review";
      const prior = parts.get(entry.part.id);
      parts.set(entry.part.id, {
        part: entry.part,
        occurrences: (prior?.occurrences ?? 0) + 1,
        reason: !line.offer
          ? "Current price needed"
          : line.offerClass === "shipping-review"
            ? "Shipping still needs confirmation"
            : line.offerClass === "availability-review"
              ? "Availability needs confirmation"
              : "Current offer available",
        refresh: prior?.refresh !== false && refresh,
      });
    }
  return [...parts.values()]
    .sort(
      (a, b) =>
        Number(a.refresh) - Number(b.refresh) ||
        b.occurrences - a.occurrences ||
        (a.part.id < b.part.id ? -1 : 1),
    )
    .slice(0, 24);
}

export function searchAllowance(
  settings: OwnerSettings | undefined,
  at: number,
) {
  if (
    !settings?.enabled ||
    !settings.configured ||
    (settings.cooldownUntil && Date.parse(settings.cooldownUntil) > at)
  )
    return 0;
  return Math.min(
    maxApprovedLookups,
    Math.floor(
      Math.min(settings.hourly.remaining, settings.monthly.remaining) /
        worstCasePerLookup,
    ),
  );
}

export function restrictPurchasing(
  brief: UserPreferences,
  owner: UserPreferences,
): UserPreferences | undefined {
  const excludedRetailers = [
    ...new Set([...brief.excludedRetailers, ...owner.excludedRetailers]),
  ];
  const allowedRetailers = brief.allowedRetailers.filter(
    (retailer) =>
      owner.allowedRetailers.includes(retailer) &&
      !excludedRetailers.includes(retailer),
  );
  const conditions = brief.conditions.filter((condition) =>
    owner.conditions.includes(condition),
  );
  if (
    !allowedRetailers.length ||
    !conditions.length ||
    (brief.deliveryZip &&
      owner.deliveryZip &&
      brief.deliveryZip !== owner.deliveryZip)
  )
    return undefined;
  const caps = [brief.maxShippingCents, owner.maxShippingCents].filter(
    (value): value is number => value !== undefined,
  );
  return {
    ...brief,
    allowedRetailers,
    excludedRetailers,
    conditions,
    deliveryZip: brief.deliveryZip ?? owner.deliveryZip,
    allowMarketplace: Boolean(brief.allowMarketplace && owner.allowMarketplace),
    requireFreeHomeDelivery:
      brief.requireFreeHomeDelivery || owner.requireFreeHomeDelivery,
    maxShippingCents: caps.length ? Math.min(...caps) : undefined,
    memberships: brief.memberships.filter((membership) =>
      owner.memberships.includes(membership),
    ),
  };
}
