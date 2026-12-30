"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { retailers } from "@/config/retailers";
import { formatCents } from "@/lib/validation/money";
import { knownShipping } from "@/lib/retailers/shipping";
import type { RetailerResult } from "@/schemas/retailer";
import type { UserPreferences } from "@/types/domain";
import type { OfferRow } from "./client";

const shippingLabels = {
  "confirmed-free": "Confirmed free",
  "conditional-free": "Conditional free",
  paid: "Paid",
  unknown: "Unknown",
  "pickup-only": "Pickup only",
  unavailable: "Unavailable",
};

export function retailerName(id: string) {
  return (
    retailers.find((retailer) => retailer.id === id)?.name ??
    (id === "micro-center" ? "Micro Center" : id.replace(/^manual:/, ""))
  );
}

export function OfferTable({
  rows,
  preferences,
  assign,
  busy,
}: {
  rows: OfferRow[];
  preferences: UserPreferences;
  assign?: (row: OfferRow, confirmed: boolean) => void;
  busy?: string;
}) {
  const [sort, setSort] = useState("total");
  const [review, setReview] = useState("");
  function total(offer: RetailerResult) {
    const shipping =
      offer.minimumOrderCents === undefined
        ? knownShipping(offer, preferences)
        : null;
    return shipping === null
      ? Number.POSITIVE_INFINITY
      : offer.priceCents + shipping;
  }
  const sorted = [...rows].sort((left, right) => {
    const a = left.offer;
    const b = right.offer;
    if (sort === "retailer")
      return (
        retailerName(a.retailerId).localeCompare(retailerName(b.retailerId)) ||
        a.priceCents - b.priceCents
      );
    if (sort === "freshness")
      return (
        Date.parse(b.source.retrievedAt) - Date.parse(a.source.retrievedAt) ||
        a.priceCents - b.priceCents
      );
    if (sort === "price") return a.priceCents - b.priceCents;
    return total(a) - total(b) || a.priceCents - b.priceCents;
  });
  return (
    <>
      <label className="offer-sort">
        Sort offers{" "}
        <select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="total">Known delivered subtotal</option>
          <option value="price">Item price</option>
          <option value="retailer">Retailer</option>
          <option value="freshness">Last checked</option>
        </select>
      </label>
      <div
        className="offer-scroll"
        tabIndex={0}
        role="region"
        aria-label="Retailer offers"
      >
        <table className="offer-table">
          <thead>
            <tr>
              <th scope="col">Product and seller</th>
              <th scope="col">Condition and stock</th>
              <th scope="col">Item price</th>
              <th scope="col">Shipping</th>
              <th scope="col">Tax</th>
              <th
                scope="col"
                aria-sort={sort === "total" ? "ascending" : undefined}
              >
                Delivered before tax
              </th>
              <th scope="col">Match and last checked</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const { offer, ticket } = row;
              const subtotal = total(offer);
              const shipping =
                offer.minimumOrderCents === undefined
                  ? knownShipping(offer, preferences)
                  : null;
              return (
                <tr key={offer.id}>
                  <td>
                    <strong>{offer.title}</strong>
                    <small>
                      {retailerName(offer.retailerId)} · Seller{" "}
                      {offer.seller ?? "unknown"}
                    </small>
                  </td>
                  <td className="capitalize">
                    {offer.condition}
                    <small>{offer.availability.replaceAll("-", " ")}</small>
                  </td>
                  <td>
                    {formatCents(offer.priceCents)}
                    {offer.originalPriceCents !== undefined && (
                      <small>
                        Listed original {formatCents(offer.originalPriceCents)}
                      </small>
                    )}
                  </td>
                  <td>
                    {offer.shippingStatus === "confirmed-free" &&
                    shipping === null
                      ? "Verify destination or order terms"
                      : shippingLabels[offer.shippingStatus]}
                    {shipping !== null && (
                      <small>{formatCents(shipping)}</small>
                    )}
                    {offer.shippingCents === null &&
                      offer.quotedShippingCents !== undefined && (
                        <small>
                          Unverified quote{" "}
                          {formatCents(offer.quotedShippingCents)}
                        </small>
                      )}
                    {offer.shippingNote && <small>{offer.shippingNote}</small>}
                  </td>
                  <td>
                    {offer.taxCents === undefined
                      ? "Unknown"
                      : formatCents(offer.taxCents)}
                    {offer.taxCents === undefined &&
                      offer.quotedTaxCents !== undefined && (
                        <small>
                          Reported tax {formatCents(offer.quotedTaxCents)}
                        </small>
                      )}
                  </td>
                  <td>
                    {Number.isFinite(subtotal)
                      ? formatCents(subtotal)
                      : "Unknown"}
                  </td>
                  <td>
                    <Badge
                      tone={offer.match.status === "exact" ? "green" : "amber"}
                      className="capitalize"
                    >
                      {offer.match.status}
                    </Badge>
                    <small>
                      <time dateTime={offer.source.retrievedAt}>
                        {new Date(offer.source.retrievedAt).toLocaleString()}
                      </time>
                    </small>
                    <details>
                      <summary>Matching evidence</summary>
                      <ul>
                        {offer.match.evidence.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </details>
                  </td>
                  <td className="offer-actions">
                    {offer.url && (
                      <a
                        className="section-link"
                        href={offer.url}
                        rel="noreferrer"
                      >
                        Retailer page
                      </a>
                    )}
                    {assign &&
                      ticket &&
                      (offer.match.status === "probable" &&
                      review !== offer.id ? (
                        <Button
                          size="sm"
                          type="button"
                          variant="outline"
                          onClick={() => setReview(offer.id)}
                        >
                          Review match
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            assign(row, offer.match.status === "probable")
                          }
                        >
                          {offer.match.status === "probable"
                            ? "Confirm and add"
                            : "Select offer"}
                        </Button>
                      ))}
                    {review === offer.id && (
                      <small>
                        Verify the part number and variant on the retailer page
                        before confirming.
                      </small>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
