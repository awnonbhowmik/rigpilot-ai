import type { Metadata } from "next";
import Link from "next/link";
import { Cable, Fan, Monitor, PenTool, Usb } from "lucide-react";
import { PageHeading } from "@/components/layout/page-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AddAccessory } from "@/features/catalog/accessory-draft";
import { AccessoryVisual } from "@/features/catalog/part-visual";
import { accessoryCatalog, accessoryLabels } from "@/lib/hardware/accessories";

export const metadata: Metadata = { title: "Hardware Accessories" };
const icons = {
  fan: Fan,
  monitor: Monitor,
  "pen-display": PenTool,
  adapter: Cable,
  "usb-card": Usb,
  cable: Cable,
  "usb-hub": Usb,
};

export default function AccessoriesPage() {
  return (
    <div className="hardware-catalog">
      <PageHeading
        title="Hardware Accessories"
        description="Choose exact models for the displays, adapters, and cooling in your draft."
        actions={
          <Button asChild>
            <Link href="/builder/manual">Open Manual Builder</Link>
          </Button>
        }
      />
      <div className="feature-grid">
        {accessoryCatalog.map((part) => {
          const Icon = icons[part.kind];
          return (
            <Card key={part.id} className="feature-card">
              <AccessoryVisual part={part} />
              <p className="hardware-product-brand">
                <Icon size={18} aria-hidden="true" />{" "}
                {accessoryLabels[part.kind]}
              </p>
              <h2>{part.name}</h2>
              <p>{part.description}</p>
              <div className="part-actions">
                <AddAccessory part={part} />
                <a className="section-link" href={part.url}>
                  Manufacturer specifications{" "}
                  <span className="sr-only">for {part.name}</span>
                </a>
              </div>
            </Card>
          );
        })}
      </div>
      <div className="hardware-footer">
        <Link className="section-link" href="/catalog/photo-credits">
          Photo credits
        </Link>
      </div>
    </div>
  );
}
