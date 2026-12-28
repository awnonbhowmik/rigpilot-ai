import type { Component, RetailerOffer, UserPreferences } from "@/types/domain";

export interface RetailerSearchProvider {
  readonly id: string;
  search(
    input: {
      component: Pick<Component, "id" | "name" | "model">;
      preferences: UserPreferences;
    },
    signal?: AbortSignal,
  ): Promise<RetailerOffer[]>;
}

export function matchesRetailerPreferences(
  offer: RetailerOffer,
  preferences: UserPreferences,
) {
  if (
    !preferences.allowedRetailers.includes(offer.retailerId) ||
    preferences.excludedRetailers.includes(offer.retailerId) ||
    !preferences.conditions.includes(offer.condition) ||
    (!preferences.allowMarketplace && offer.marketplace !== false)
  )
    return false;

  const hasMembership =
    !offer.membership || preferences.memberships.includes(offer.membership);
  const matchesZip =
    !preferences.deliveryZip || preferences.deliveryZip === offer.deliveryZip;
  const knownShipping =
    hasMembership && matchesZip ? offer.shippingCents : null;

  if (
    preferences.requireFreeHomeDelivery &&
    (offer.homeDelivery !== true || knownShipping !== 0)
  )
    return false;
  if (
    preferences.maxShippingCents !== undefined &&
    (knownShipping === null || knownShipping > preferences.maxShippingCents)
  )
    return false;
  return true;
}
