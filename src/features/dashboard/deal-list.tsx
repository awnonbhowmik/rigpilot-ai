import { HardwareFigure } from "@/features/catalog/part-visual";
import { resolveHardwareVisual } from "@/lib/hardware/visuals";
import { demoDeals } from "@/config/demo";
import { retailers } from "@/config/retailers";
import { formatCents } from "@/lib/validation/money";
import { Badge } from "@/components/ui/badge";

export function DealList({ deals = demoDeals }: { deals?: typeof demoDeals }) {
  return (
    <ul className="record-list">
      {deals.map(({ offer, name, kind, previousPriceCents }) => {
        const retailer = retailers.find(({ id }) => id === offer.retailerId);
        const shipping =
          offer.shippingCents === null
            ? "Shipping unknown"
            : offer.shippingCents === 0
              ? "Free delivery"
              : `${formatCents(offer.shippingCents)} shipping`;
        const savings = Math.round(
          ((previousPriceCents - offer.priceCents) / previousPriceCents) * 100,
        );
        return (
          <li className="record-row" key={offer.id}>
            <HardwareFigure
              compact
              visual={{ ...resolveHardwareVisual(kind), demonstration: true }}
            />
            <div className="record-text">
              <strong>{name}</strong>
              <small>
                {retailer?.name} · {shipping}
              </small>
            </div>
            <div className="record-price">
              <strong>{formatCents(offer.priceCents)}</strong>
              <del>{formatCents(previousPriceCents)}</del>
            </div>
            <Badge tone="green" className="discount-badge">
              −{savings}%
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}
