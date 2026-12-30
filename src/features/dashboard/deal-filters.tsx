"use client";

import Link from "next/link";
import { Settings2, Tag } from "lucide-react";
import { useState } from "react";
import { retailers } from "@/config/retailers";
import { browseDemoDeals } from "@/lib/retailers/demo-provider";
import { useRetailerPreferences } from "@/lib/retailers/preferences-store";
import { DealList } from "./deal-list";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function DealFilters() {
  const preferences = useRetailerPreferences();
  const [retailer, setRetailer] = useState("");
  const [freeShipping, setFreeShipping] = useState(false);
  const deals = browseDemoDeals({
    ...preferences,
    requireFreeHomeDelivery:
      freeShipping || preferences.requireFreeHomeDelivery,
  }).filter(({ offer }) => !retailer || offer.retailerId === retailer);

  return (
    <Card className="feature-card">
      <div className="feature-toolbar">
        <div className="filter-controls">
          <label>
            Retailer
            <select
              value={retailer}
              onChange={(event) => setRetailer(event.target.value)}
            >
              <option value="">All allowed retailers</option>
              {retailers.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={freeShipping || preferences.requireFreeHomeDelivery}
              disabled={preferences.requireFreeHomeDelivery}
              onChange={(event) => setFreeShipping(event.target.checked)}
            />{" "}
            Free home delivery
          </label>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/settings">
            <Settings2 size={16} /> Retailer preferences
          </Link>
        </Button>
      </div>
      <h2>
        <Tag size={18} /> Sample offers{" "}
        <span className="muted">({deals.length})</span>
      </h2>
      {deals.length ? (
        <DealList deals={deals} />
      ) : (
        <p className="empty-inline" role="status">
          No sample offers match these preferences.
        </p>
      )}
    </Card>
  );
}
