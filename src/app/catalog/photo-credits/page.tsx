import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/layout/page-heading";
import { PhotoCredit } from "@/features/catalog/photo-credit";
import { referenceImages } from "@/lib/hardware/catalog-photos";
import { reviewedImages } from "@/lib/hardware/images";

export const metadata: Metadata = { title: "Catalog Photo Credits" };

export default function PhotoCreditsPage() {
  const photos = [
    ...reviewedImages.map(({ productImage }) => productImage),
    ...Object.values(referenceImages),
  ].sort((first, second) => first.alt.localeCompare(second.alt));
  return (
    <div className="hardware-catalog">
      <PageHeading
        title="Catalog Photo Credits"
        description="Listings marked Reference photo show a real example of the hardware type. The specifications come from the selected model."
      />
      <ul className="catalog-photo-credits">
        {photos.map((photo) => (
          <li key={photo.path}>
            <strong>{photo.alt}</strong>
            <p className="muted">
              <PhotoCredit photo={photo} />
            </p>
          </li>
        ))}
      </ul>
      <Link className="section-link" href="/catalog">
        Browse hardware
      </Link>
    </div>
  );
}
