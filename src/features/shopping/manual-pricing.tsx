"use client";

import Link from "next/link";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { ExternalLink, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { defaultRetailerPreferences } from "@/config/retailers";
import type { Draft } from "@/features/catalog/model/draft";
import { costBuild, offerStillMatches } from "@/lib/retailers/build-cost";
import { formatCents, parseDollarInput } from "@/lib/validation/money";
import type { RetailerResult } from "@/schemas/retailer";
import { offerCondition } from "@/schemas/domain";
import type { Component } from "@/types/domain";
import { ownerRequest, temporaryOffers, type OwnerSettings } from "./client";
import { retailerName } from "./offer-table";

export function useOwnerPricing(active: boolean) {
  const [stored, setStored] = useState<RetailerResult[]>([]);
  const [prefs, setPrefs] = useState(defaultRetailerPreferences);
  const [error, setError] = useState("");
  const volatile = useSyncExternalStore(
    temporaryOffers.subscribe,
    temporaryOffers.read,
    temporaryOffers.server,
  );
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    Promise.all([
      ownerRequest<{ offers: RetailerResult[] }>(
        "offers",
        undefined,
        controller.signal,
      ),
      ownerRequest<OwnerSettings>("settings", undefined, controller.signal),
    ]).then(
      ([selections, config]) => {
        setStored(selections.offers);
        setPrefs(config.preferences);
      },
      (failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      },
    );
    return () => controller.abort();
  }, [active]);

  const offers = active
    ? [
        ...volatile,
        ...stored.filter(
          (offer) =>
            !volatile.some((item) => item.componentId === offer.componentId),
        ),
      ]
    : [];
  return {
    offers,
    prefs,
    error,
    async save(fields: Record<string, unknown>) {
      const { offer } = await ownerRequest<{ offer: RetailerResult }>(
        "manual",
        fields,
      );
      temporaryOffers.remove(offer.componentId);
      setStored((previous) => [
        offer,
        ...previous.filter((item) => item.componentId !== offer.componentId),
      ]);
    },
    async remove(componentId: string) {
      await ownerRequest("remove", { componentId });
      temporaryOffers.remove(componentId);
      setStored((previous) =>
        previous.filter((item) => item.componentId !== componentId),
      );
    },
  };
}

type Pricing = ReturnType<typeof useOwnerPricing>;

export function PartPrice({
  part,
  pricing,
  accessory = false,
}: {
  part: Pick<Component, "id" | "name"> & Partial<Pick<Component, "source">>;
  pricing: Pricing;
  accessory?: boolean;
}) {
  const offer = pricing.offers.find(
    ({ componentId }) => componentId === part.id,
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [viewedAt] = useState(Date.now);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const shipping = value("shipping");
    const tax = value("tax");
    const taxCents = tax ? parseDollarInput(tax) : undefined;
    const price = parseDollarInput(value("price"));
    const shippingCents = shipping ? parseDollarInput(shipping) : null;
    if (
      price === null ||
      price <= 0 ||
      (shipping && shippingCents === null) ||
      taxCents === null
    ) {
      setMessage("Enter valid USD amounts for price, shipping and tax.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await pricing.save({
        componentId: part.id,
        retailer: value("retailer"),
        url: value("url") || undefined,
        seller: value("seller") || undefined,
        priceCents: price,
        shippingCents,
        taxCents,
        checkedQuantity: value("quantity")
          ? Number(value("quantity"))
          : undefined,
        exactProduct: form.has("exactProduct"),
        checkedFreeDelivery: form.has("checkedFreeDelivery"),
        deliveryZip: value("zip") || undefined,
        homeDelivery: form.has("delivery"),
        marketplace:
          value("marketplace") === "unknown"
            ? null
            : value("marketplace") === "yes",
        condition: value("condition"),
        availability: value("availability"),
        checkedAt: value("time")
          ? new Date(`${value("checkedAt")}T${value("time")}`).toISOString()
          : value("checkedAt"),
      });
      setManualOpen(false);
    } catch (failure) {
      setMessage(
        failure instanceof Error
          ? failure.message
          : "The price could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="part-pricing">
      {offer ? (
        <>
          <div className="draft-item-heading">
            <strong>{formatCents(offer.priceCents)}</strong>
            <Badge tone={offer.source.mode === "user" ? "amber" : "accent"}>
              {offer.source.mode === "user"
                ? "User-entered · unverified"
                : "SerpApi quote"}
            </Badge>
          </div>
          <small>
            {retailerName(offer.retailerId)} · Seller{" "}
            {offer.seller ?? "unknown"} · Shipping{" "}
            {offer.shippingCents === null
              ? "unknown"
              : formatCents(offer.shippingCents)}
          </small>
          <small>
            Condition {offer.condition} · Checked{" "}
            <time dateTime={offer.source.retrievedAt}>
              {offer.source.retrievedAt.slice(0, 10)}
            </time>
          </small>
          {!offerStillMatches(offer, pricing.prefs) && (
            <small className="form-error">
              This offer needs review under your saved retailer or delivery
              preferences.
            </small>
          )}
          {offer.source.expiresAt &&
            Date.parse(offer.source.expiresAt) <= viewedAt && (
              <small className="form-error">
                This quote has expired. Refresh the selected part.
              </small>
            )}
          <div className="draft-controls">
            {offer.url && (
              <a className="section-link" href={offer.url} rel="noreferrer">
                Retailer page <ExternalLink size={13} />
              </a>
            )}
            <Button
              size="sm"
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMessage("");
                try {
                  await pricing.remove(part.id);
                } catch (failure) {
                  setMessage(
                    failure instanceof Error
                      ? failure.message
                      : "The offer could not be removed.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              Remove offer
            </Button>
          </div>
        </>
      ) : (
        <small>Unpriced</small>
      )}
      <div className="draft-controls">
        {!accessory && part.source?.mode === "external" && (
          <Button size="sm" asChild variant="outline">
            <Link
              prefetch={false}
              href={`/deals?component=${encodeURIComponent(part.id)}`}
            >
              {offer ? "Refresh or replace offer" : "Find retailer offers"}
            </Link>
          </Button>
        )}
        <Button
          size="sm"
          type="button"
          variant="ghost"
          aria-expanded={manualOpen}
          onClick={() => {
            setManualOpen(!manualOpen);
            setMessage("");
          }}
        >
          {manualOpen ? "Close manual pricing" : "Enter price manually"}
        </Button>
      </div>
      {manualOpen && (
        <form
          className="feature-form manual-offer-form"
          onSubmit={submit}
          aria-label={`Manual price for ${part.name}`}
        >
          <p className="muted">
            Check this exact model, its seller and condition, and shipping to
            your ZIP on the retailer page. Leave any unchecked field unknown.
          </p>
          <div className="form-columns">
            <label>
              Retailer
              <input name="retailer" required maxLength={100} />
            </label>
            <label>
              Seller
              <input name="seller" maxLength={160} />
            </label>
            <label>
              Retailer URL
              <input
                name="url"
                type="url"
                maxLength={2000}
                placeholder="https://"
              />
            </label>
            <label>
              Price per item (USD)
              <input name="price" required inputMode="decimal" maxLength={13} />
            </label>
            <label>
              Shipping per item (USD)
              <input
                name="shipping"
                inputMode="decimal"
                placeholder="Unknown"
                maxLength={13}
              />
            </label>
            <label>
              Checked quantity
              <input
                name="quantity"
                type="number"
                min={1}
                max={16}
                placeholder="Unknown"
              />
            </label>
            <label>
              Tax per item (USD)
              <input
                name="tax"
                inputMode="decimal"
                placeholder="Unknown"
                maxLength={13}
              />
            </label>
            <label>
              Delivery ZIP code
              <input
                name="zip"
                defaultValue={pricing.prefs.deliveryZip}
                inputMode="numeric"
                maxLength={5}
              />
            </label>
            <label>
              Condition
              <select name="condition" defaultValue="unknown">
                {offerCondition.options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
            <label>
              Availability
              <select name="availability" defaultValue="unknown">
                <option value="unknown">Unknown</option>
                <option value="in-stock">In stock</option>
                <option value="out-of-stock">Out of stock</option>
              </select>
            </label>
            <label>
              Marketplace seller
              <select name="marketplace" defaultValue="unknown">
                <option value="unknown">Unknown</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
            <label>
              Checked on
              <input
                name="checkedAt"
                type="date"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </label>
            <label>
              Local check time
              <input name="time" type="time" />
            </label>
          </div>
          <label className="checkbox-label">
            <input type="checkbox" name="delivery" /> Home delivery
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="checkedFreeDelivery" /> Checkout showed
            free home delivery to the checked ZIP
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="exactProduct" /> I checked the exact
            model and variant
          </label>
          <div>
            <Button size="sm" type="submit" disabled={busy}>
              Save manual offer
            </Button>
          </div>
        </form>
      )}
      {message && (
        <p className="form-error" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}

export function BuildPricing({
  draft,
  pricing,
}: {
  draft: Draft;
  pricing: Pricing;
}) {
  const [inputs, setInputs] = useState<{
    budget: number | null;
    rate: number | null;
  }>({ budget: null, rate: null });
  const [error, setError] = useState("");
  const costs = costBuild(
    draft,
    pricing.offers,
    pricing.prefs,
    inputs.budget,
    inputs.rate,
  );
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const budget = String(data.get("budget") ?? "").trim();
    const tax = String(data.get("tax") ?? "").trim();
    const budgetCents = budget ? parseDollarInput(budget) : null;
    const rate = tax ? parseDollarInput(tax) : null;
    if (
      (budget && budgetCents === null) ||
      (tax && (rate === null || rate > 10_000))
    ) {
      setError("Enter a valid budget and a tax rate from 0% to 100%.");
      return;
    }
    setError("");
    setInputs({ budget: budgetCents, rate });
  }
  return (
    <Card className="feature-card">
      <h2>
        <Tag size={18} /> Build costs
      </h2>
      <form className="feature-form" onSubmit={apply}>
        <div className="form-columns">
          <label>
            Budget (USD)
            <input
              name="budget"
              inputMode="decimal"
              placeholder="Optional"
              maxLength={13}
            />
          </label>
          <label>
            Estimated sales tax (%)
            <input
              name="tax"
              inputMode="decimal"
              placeholder="Unknown"
              maxLength={6}
            />
          </label>
        </div>
        <div>
          <Button type="submit" variant="outline" size="sm">
            Update estimate
          </Button>
        </div>
      </form>
      {(error || pricing.error) && (
        <p className="form-error" role="alert">
          {error || pricing.error}
        </p>
      )}
      <dl className="detail-list">
        <div>
          <dt>Priced components</dt>
          <dd>{formatCents(costs.subtotal)}</dd>
        </div>
        <div>
          <dt>Known shipping</dt>
          <dd>{formatCents(costs.shipping)}</dd>
        </div>
        <div>
          <dt>Estimated sales tax</dt>
          <dd>{costs.tax === null ? "Unknown" : formatCents(costs.tax)}</dd>
        </div>
        <div>
          <dt>Known total so far</dt>
          <dd>{formatCents(costs.knownTotal)}</dd>
        </div>
        <div>
          <dt>Estimated build total</dt>
          <dd>
            {costs.total === null ? "Unresolved" : formatCents(costs.total)}
          </dd>
        </div>
        <div>
          <dt>Unpriced components</dt>
          <dd>{costs.unpriced}</dd>
        </div>
        <div>
          <dt>Priced items with unresolved shipping</dt>
          <dd>{costs.unresolvedShipping}</dd>
        </div>
        {costs.policyConflicts > 0 && (
          <div>
            <dt>Items needing policy review</dt>
            <dd>{costs.policyConflicts}</dd>
          </div>
        )}
        {inputs.budget !== null && (
          <>
            <div>
              <dt>Budget remaining</dt>
              <dd>
                {costs.remaining === null
                  ? "Unresolved"
                  : formatCents(costs.remaining)}
              </dd>
            </div>
            <div>
              <dt>Known amount over budget</dt>
              <dd>
                {costs.overBudget === null
                  ? costs.total === null
                    ? "Unresolved"
                    : formatCents(0)
                  : formatCents(costs.overBudget)}
              </dd>
            </div>
          </>
        )}
      </dl>
      {costs.groups.length > 0 && (
        <div className="retailer-groups">
          <h3>Selected offers by retailer</h3>
          <dl className="detail-list">
            {costs.groups.map(([id, group]) => (
              <div key={id}>
                <dt>
                  {retailerName(id)} · {group.items} items
                </dt>
                <dd>
                  {formatCents(group.subtotal)} parts ·{" "}
                  {formatCents(group.shipping)} known shipping
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <p className="muted">
        The optional sales tax rate applies to the parts subtotal. Checkout
        determines the final price, tax, shipping, and availability.
      </p>
    </Card>
  );
}
