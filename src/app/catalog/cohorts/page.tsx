import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/layout/page-heading";
import { Card } from "@/components/ui/card";
import { hardwareCohorts } from "@/lib/hardware/cohorts";
import { curatedParts } from "@/features/catalog/model/curated";
import { categoryLabels } from "@/features/catalog/model/categories";

export const metadata: Metadata = { title: "Hardware Planning Cohorts" };
const products = new Map(curatedParts.map((part) => [part.id, part]));

export default function HardwareCohortsPage() {
  return (
    <div className="hardware-catalog">
      <PageHeading
        title="Hardware Planning Cohorts"
        description="Explore complementary parts and the evidence you should check for a practical build."
      />
      <div className="feature-grid">
        {hardwareCohorts.map((cohort) => (
          <Card className="feature-card" key={cohort.id}>
            <h2>{cohort.name}</h2>
            <p>{cohort.notes}</p>
            <details>
              <summary>Exact components</summary>
              <ul className="product-related">
                {cohort.parts.map((id) => {
                  const part = products.get(id);
                  return part ? (
                    <li key={id}>
                      <Link href={`/catalog/${id}`}>{part.name}</Link>
                      <small>{categoryLabels[part.kind]}</small>
                    </li>
                  ) : null;
                })}
              </ul>
            </details>
          </Card>
        ))}
      </div>
    </div>
  );
}
