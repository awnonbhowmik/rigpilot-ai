import type { Draft } from "@/features/catalog/model/draft";
import type { RetailerResult } from "@/schemas/retailer";
import type { UserPreferences } from "@/types/domain";
import { matchesSellerAndRetailer } from "./provider";
import { knownShipping, meetsShippingPolicy } from "./shipping";

export function costBuild(
  draft: readonly {
    part: Pick<Draft[number]["part"], "id">;
    quantity: number;
  }[],
  offers: readonly RetailerResult[],
  preferences: UserPreferences,
  budgetCents: number | null,
  taxBasisPoints: number | null,
  now = Date.now(),
) {
  let subtotal = 0;
  let shipping = 0;
  let observedTax = 0;
  let unpriced = 0;
  let unresolvedShipping = 0;
  let unresolvedTax = 0;
  let policyConflicts = 0;
  const groups = new Map<
    string,
    { items: number; subtotal: number; shipping: number }
  >();
  for (const { part, quantity } of draft) {
    const offer = offers.find((candidate) => candidate.componentId === part.id);
    if (
      !offer ||
      offer.availability === "out-of-stock" ||
      (offer.source.expiresAt && Date.parse(offer.source.expiresAt) <= now)
    ) {
      unpriced += quantity;
      continue;
    }
    if (!offerStillMatches(offer, preferences)) policyConflicts += quantity;
    const price = offer.priceCents * quantity;
    subtotal += price;
    const delivery = meetsShippingPolicy(offer, preferences)
      ? knownShipping(offer, preferences)
      : null;
    if (delivery === null) unresolvedShipping += quantity;
    else shipping += delivery * quantity;
    if (offer.taxCents === undefined) unresolvedTax += quantity;
    else observedTax += offer.taxCents * quantity;
    const group = groups.get(offer.retailerId) ?? {
      items: 0,
      subtotal: 0,
      shipping: 0,
    };
    groups.set(offer.retailerId, {
      items: group.items + quantity,
      subtotal: group.subtotal + price,
      shipping: group.shipping + (delivery ?? 0) * quantity,
    });
  }
  const tax = unpriced
    ? null
    : taxBasisPoints === null
      ? unresolvedTax
        ? null
        : observedTax
      : Number(
          (BigInt(subtotal) * BigInt(taxBasisPoints) + BigInt(5000)) /
            BigInt(10000),
        );
  const knownTotal = subtotal + shipping + (tax ?? observedTax);
  const total =
    draft.length &&
    !unpriced &&
    !unresolvedShipping &&
    !policyConflicts &&
    tax !== null
      ? knownTotal
      : null;
  return {
    subtotal,
    shipping,
    tax,
    total,
    knownTotal,
    unpriced,
    unresolvedShipping,
    policyConflicts,
    groups: [...groups.entries()],
    remaining:
      budgetCents !== null && total !== null
        ? Math.max(0, budgetCents - total)
        : null,
    overBudget:
      budgetCents !== null && knownTotal > budgetCents
        ? knownTotal - budgetCents
        : null,
  };
}

export function offerStillMatches(
  offer: RetailerResult,
  preferences: UserPreferences,
) {
  return (
    meetsShippingPolicy(offer, preferences) &&
    (offer.source.mode === "user" && offer.retailerId.startsWith("manual:")
      ? !preferences.excludedRetailers.includes(offer.retailerId) &&
        preferences.conditions.includes(offer.condition) &&
        (preferences.allowMarketplace || offer.marketplace === false)
      : matchesSellerAndRetailer(offer, preferences))
  );
}
