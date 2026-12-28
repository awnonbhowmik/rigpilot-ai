import type { RetailerResult } from "@/schemas/retailer";
import type { Component, RetailerOffer, UserPreferences } from "@/types/domain";

export type ReserveRetailerCall = (
  stage: "shopping" | "product",
) => Promise<void>;

export interface RetailerSearchProvider {
  readonly id: string;
  search(
    input: {
      component: Component;
      preferences: UserPreferences;
      refresh: boolean;
      maxCalls: number;
    },
    reserve: ReserveRetailerCall,
  ): Promise<RetailerResult[]>;
}

export function matchesRetailerPreferences(
  offer: RetailerOffer,
  preferences: UserPreferences,
) {
  if (!matchesSellerAndRetailer(offer, preferences)) return false;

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

export function matchesSellerAndRetailer(
  offer: RetailerOffer,
  preferences: UserPreferences,
) {
  return (
    preferences.allowedRetailers.includes(offer.retailerId) &&
    !preferences.excludedRetailers.includes(offer.retailerId) &&
    preferences.conditions.includes(offer.condition) &&
    (preferences.allowMarketplace || offer.marketplace === false)
  );
}
