import type { Metadata } from "next";
import Link from "next/link";
import { getOwner, authSettings } from "@/lib/auth/auth.server";
import { catalogFor } from "@/features/catalog/model/catalog.server";
import { catalogIdSchema } from "@/schemas/catalog";
import { DealFilters } from "@/features/dashboard/deal-filters";
import { LiveDealFinder } from "@/features/shopping/deal-finder";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Deal Finder" };
export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await getOwner();
  const params = await searchParams;
  const id = catalogIdSchema.safeParse(params.component);
  const part =
    owner && id.success
      ? await catalogFor("hardware")
          .get(id.data)
          .catch(() => null)
      : null;
  return (
    <>
      <PageHeading
        title="Deal Finder"
        description={
          owner
            ? "Compare retailer prices, seller information, and delivery evidence."
            : "Filter sample offers and review how shipping preferences affect results."
        }
        actions={
          !owner && authSettings() ? (
            <Button asChild variant="outline">
              <Link href="/settings">Owner sign-in</Link>
            </Button>
          ) : undefined
        }
      />
      {owner && params.source !== "demo" ? (
        <LiveDealFinder
          initial={part ? { id: part.id, name: part.name } : undefined}
        />
      ) : (
        <DealFilters />
      )}
    </>
  );
}
