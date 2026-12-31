import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/layout/page-heading";
import { Card } from "@/components/ui/card";
import { ImageCredit } from "@/features/catalog/image-credit";
import { curatedParts } from "@/features/catalog/model/curated";
import { exactVisualCredit, exactVisuals } from "@/lib/hardware/visuals/exact";

export const metadata: Metadata = { title: "Catalog Image Credits" };

const names = new Map(curatedParts.map(({ id, name }) => [id, name]));

export default function ImageCreditsPage() {
  return (
    <>
      <PageHeading
        title="Catalog Image Credits"
        description="Sources, reuse terms and changes for licensed hardware images."
      />
      <Card className="feature-card">
        <ul>
          {exactVisuals.map(({ id, productImage }) => (
            <li key={id}>
              <Link href={`/catalog/${id}`}>
                {names.get(id) ?? productImage.alt}
              </Link>
              <p className="muted">
                <ImageCredit attribution={exactVisualCredit(productImage)} />
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
