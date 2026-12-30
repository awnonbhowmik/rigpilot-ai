"use client";

import { PartVisual } from "@/features/catalog/part-visual";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DealFilters } from "@/features/dashboard/deal-filters";
import {
  readPreferences,
  RetailerPreferenceFields,
} from "@/components/layout/retailer-settings";
import { updateManualDraft } from "@/features/builder/draft-store";
import { parseDollarInput } from "@/lib/validation/money";
import type { Component } from "@/types/domain";
import { componentSchema } from "@/schemas/domain";
import {
  ownerRequest,
  temporaryOffers,
  type OfferRow,
  type OwnerSettings,
  type SearchResponse,
} from "./client";
import { OfferTable } from "./offer-table";
import { UsageSummary } from "./owner-settings";

type Part = Component;

export function LiveDealFinder({ initial }: { initial?: Part }) {
  const router = useRouter();
  const [settings, setSettings] = useState<OwnerSettings>();
  const [part, setPart] = useState(initial?.id ?? "");
  const [items, setItems] = useState<Part[]>(initial ? [initial] : []);
  const [result, setResult] = useState<SearchResponse>();
  const [searchPrefs, setSearchPrefs] =
    useState<OwnerSettings["preferences"]>();
  const [message, setMessage] = useState("");
  const [catalogEmpty, setCatalogEmpty] = useState(false);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    ownerRequest<OwnerSettings>("settings", undefined, controller.signal).then(
      setSettings,
      (error: Error) => {
        if (!controller.signal.aborted) setMessage(error.message);
      },
    );
    return () => controller.abort();
  }, []);

  async function browse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("catalog");
    setMessage("");
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    try {
      const { items: raw } = await ownerRequest<{ items: unknown }>(
        `catalog?name=${encodeURIComponent(name)}`,
      );
      const items = componentSchema.array().max(20).parse(raw);
      setItems(items);
      setPart(items[0]?.id ?? "");
      setCatalogEmpty(items.length === 0);
      setResult(undefined);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Catalog search unavailable.",
      );
    } finally {
      setBusy("");
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setResult(undefined);
    const fields = new FormData(
      event.currentTarget,
      (event.nativeEvent as SubmitEvent).submitter,
    );
    const preferences = readPreferences(fields);
    const max = String(fields.get("maxPrice") ?? "").trim();
    const maxPriceCents = max ? parseDollarInput(max) : undefined;
    if (!part || !preferences.success || maxPriceCents === null) {
      setMessage(
        "Select a component and check your retailer, ZIP, condition, and price filters.",
      );
      return;
    }
    setSearchPrefs(preferences.data);
    setBusy("search");
    try {
      const found = await ownerRequest<SearchResponse>("search", {
        componentId: part,
        preferences: preferences.data,
        maxPriceCents,
        refresh: fields.get("action") === "refresh",
        includeShippingReview: fields.has("review"),
      });
      setResult(found);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Retailer search unavailable.",
      );
    } finally {
      setBusy("");
      ownerRequest<OwnerSettings>("settings").then(setSettings, () => {});
    }
  }

  async function assign(row: OfferRow, acceptProbable: boolean) {
    setMessage("");
    setBusy(row.offer.id);
    try {
      const selected = await ownerRequest<{
        offer: OfferRow["offer"];
        persistent: boolean;
        part: Component;
      }>("select", { ticket: row.ticket, acceptProbable });
      const added = updateManualDraft({ type: "add", part: selected.part });
      if (added.error) throw new Error(added.error);
      if (!selected.persistent) temporaryOffers.set(selected.offer);
      else temporaryOffers.remove(selected.offer.componentId);
      router.push("/builder/manual");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The offer could not be assigned.",
      );
    } finally {
      setBusy("");
    }
  }

  if (!settings)
    return (
      <Card className="feature-card">
        <p role={message ? "alert" : "status"}>
          {message || "Loading owner retailer settings…"}
        </p>
      </Card>
    );
  if (!settings.enabled || !settings.configured)
    return (
      <>
        <Card className="feature-card">
          <h2>Live retailer searches are disabled</h2>
          <p>
            Owner controls and quota details are available in Settings. The
            offers below are demonstration fixtures.
          </p>
        </Card>
        <DealFilters />
      </>
    );
  return (
    <div className="retailer-workspace">
      <Card className="feature-card">
        <h2>
          <Search size={18} /> Find retailer offers
        </h2>
        <form
          className="feature-form retailer-catalog-search"
          onSubmit={browse}
        >
          <label>
            Find hardware
            <input
              type="search"
              name="name"
              maxLength={80}
              placeholder="Product name, manufacturer, or part number"
            />
          </label>
          <Button type="submit" variant="outline" disabled={Boolean(busy)}>
            Search hardware catalog
          </Button>
        </form>
        <form className="feature-form" onSubmit={search}>
          <label>
            Catalog component
            <select
              value={part}
              onChange={(event) => {
                setPart(event.target.value);
                setResult(undefined);
              }}
            >
              <option value="">Choose a part</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          {items
            .filter(({ id }) => id === part)
            .map((selected) => (
              <div key={selected.id} className="hardware-inline">
                <PartVisual kind={selected.kind} part={selected} compact />
                <span>{selected.name}</span>
              </div>
            ))}
          {catalogEmpty && (
            <p role="status">No imported parts match that search.</p>
          )}
          <RetailerPreferenceFields preferences={settings.preferences} />
          <label>
            Maximum item price (USD)
            <input
              name="maxPrice"
              inputMode="decimal"
              maxLength={13}
              placeholder="Optional"
            />
          </label>
          <label className="checkbox-label">
            <input type="checkbox" name="review" defaultChecked /> Show offers
            requiring shipping confirmation
          </label>
          <p className="muted">
            A search uses up to two free-plan requests for one component.
            Checkout is the final authority for price, tax, delivery
            eligibility, and availability.
          </p>
          <div className="hero-actions">
            <Button
              type="submit"
              name="action"
              value="search"
              disabled={Boolean(busy) || !part}
            >
              Search retailers
            </Button>
            <Button
              type="submit"
              name="action"
              value="refresh"
              variant="outline"
              disabled={Boolean(busy) || !part}
            >
              Refresh live prices
            </Button>
          </div>
        </form>
      </Card>
      <Card className="feature-card">
        <h2>Free API allowance</h2>
        <UsageSummary settings={settings} />
        <small>
          SerpApi validates its own Free-plan balance when you search.
        </small>
      </Card>
      {message && (
        <p className="form-error retailer-full" role="alert">
          {message}
        </p>
      )}
      {busy === "search" && (
        <p className="retailer-full" role="status">
          Checking participating retailers…
        </p>
      )}
      {result && searchPrefs && (
        <Card className="feature-card retailer-full">
          <h2>Live retailer offers</h2>
          <p className="muted">
            {result.reused
              ? "Reused fresh search results."
              : "Retrieved via SerpApi Google Shopping."}{" "}
            {result.providerRemaining !== undefined
              ? ` About ${result.providerRemaining} provider requests remain in the tighter upstream window.`
              : ""}
            {result.hiddenByPolicy
              ? `${result.hiddenByPolicy} listings were excluded by matching, condition, seller, price, or retailer policy.`
              : ""}
          </p>
          {result.offers.length ? (
            <OfferTable
              rows={result.offers}
              preferences={searchPrefs}
              assign={assign}
              busy={busy}
            />
          ) : (
            <p role="status">
              No offers meet these filters. Seller and condition may be
              unreported.
            </p>
          )}
          {result.review.length > 0 && (
            <>
              <h2>Shipping needs confirmation</h2>
              <OfferTable rows={result.review} preferences={searchPrefs} />
            </>
          )}
        </Card>
      )}
    </div>
  );
}
