import type { RetailerResult, ShippingStatus } from "@/schemas/retailer";
import type { UserPreferences, RetailerOffer } from "@/types/domain";

export function parseUsd(value: string | undefined) {
  const match =
    /^\s*(?:US\s*)?\$((?:\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.\d{2})?)\s*$/i.exec(
      value ?? "",
    );
  if (!match) return undefined;
  const [dollars, cents = "00"] = match[1].replace(/,/g, "").split(".");
  const result = Number(dollars) * 100 + Number(cents);
  return Number.isSafeInteger(result) && result <= 1_000_000_000_000
    ? result
    : undefined;
}

export function classifyShipping(text: string | undefined) {
  const note = text?.trim().slice(0, 180) || undefined;
  let status: ShippingStatus = "unknown";
  const amount = /((?:US\s*)?\$[\d,.]+)\s+(?:delivery|shipping)\b/i.exec(
    note ?? "",
  );
  const minimum =
    /(?:orders?\s+(?:over|of|above|from)|minimum(?:\s+order)?)\s+((?:US\s*)?\$[\d,.]+)/i.exec(
      note ?? "",
    );
  const quotedShippingCents = parseUsd(amount?.[1]);
  if (
    /\b(?:does not ship|shipping unavailable|delivery unavailable|cannot be shipped)\b/i.test(
      note ?? "",
    )
  )
    status = "unavailable";
  else if (
    /\b(?:store pickup only|pickup only|pick up only|in[- ]store only)\b/i.test(
      note ?? "",
    )
  )
    status = "pickup-only";
  else if (
    /\bfree\s+(?:[a-z0-9-]+\s+){0,3}(?:delivery|shipping)\b/i.test(note ?? "")
  )
    status = "conditional-free";
  else if (quotedShippingCents !== undefined && quotedShippingCents > 0)
    status = "paid";
  return {
    shippingStatus: status,
    shippingNote: note,
    quotedShippingCents,
    minimumOrderCents: parseUsd(minimum?.[1]),
  };
}

export function knownShipping(
  offer: RetailerOffer,
  preferences: UserPreferences,
) {
  if (offer.shippingCents === null || offer.homeDelivery !== true) return null;
  if (offer.membership && !preferences.memberships.includes(offer.membership))
    return null;
  if (preferences.deliveryZip && preferences.deliveryZip !== offer.deliveryZip)
    return null;
  return offer.shippingCents;
}

export function meetsShippingPolicy(
  offer: RetailerResult,
  prefs: UserPreferences,
) {
  if (
    offer.shippingStatus === "pickup-only" ||
    offer.shippingStatus === "unavailable"
  )
    return false;
  const amount = knownShipping(offer, prefs);
  if (
    prefs.requireFreeHomeDelivery &&
    (offer.shippingStatus !== "confirmed-free" ||
      !prefs.deliveryZip ||
      amount !== 0 ||
      offer.minimumOrderCents !== undefined)
  )
    return false;
  return (
    prefs.maxShippingCents === undefined ||
    (amount !== null && amount <= prefs.maxShippingCents)
  );
}
