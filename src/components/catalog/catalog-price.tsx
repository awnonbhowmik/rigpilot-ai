import { offerStillMatches } from "@/lib/retailers/build-cost";
import { knownShipping, meetsShippingPolicy } from "@/lib/retailers/shipping";
import { formatCents } from "@/lib/validation/money";
import type { useOwnerPricing } from "@/components/retailers/manual-pricing";
import { retailerName } from "@/components/retailers/offer-table";

type Pricing = ReturnType<typeof useOwnerPricing>;
export function catalogPrice(id: string, pricing: Pricing, at: number) {
  const offer = pricing.offers.find(
    ({ componentId, source }) =>
      componentId === id &&
      (!source.expiresAt || Date.parse(source.expiresAt) > at),
  );
  if (!offer) return;
  const shipping = meetsShippingPolicy(offer, pricing.prefs)
    ? knownShipping(offer, pricing.prefs)
    : null;
  const sortable =
    offer.availability === "in-stock" &&
    offerStillMatches(offer, pricing.prefs) &&
    shipping !== null &&
    (offer.source.mode === "external"
      ? !!offer.source.expiresAt
      : at - Date.parse(offer.source.retrievedAt) <= 7 * 24 * 60 * 60 * 1000);
  return {
    offer,
    shipping,
    delivered: sortable ? offer.priceCents + shipping : null,
  };
}
export function CatalogPrice({
  price,
}: {
  price: ReturnType<typeof catalogPrice>;
}) {
  if (!price) return <span className="part-price muted">Price unchecked</span>;
  return (
    <span className="part-price">
      <strong>{formatCents(price.offer.priceCents)}</strong>
      <small>
        {retailerName(price.offer.retailerId)} ·{" "}
        {price.offer.source.mode === "user" ? "Owner entered" : "Saved quote"} ·
        Shipping{" "}
        {price.shipping === null ? "unknown" : formatCents(price.shipping)}
      </small>
      <small>
        {price.offer.condition === "unknown"
          ? "Condition unknown"
          : price.offer.condition}{" "}
        ·{" "}
        {price.offer.availability === "unknown"
          ? "Availability unknown"
          : price.offer.availability.replaceAll("-", " ")}
      </small>
    </span>
  );
}
