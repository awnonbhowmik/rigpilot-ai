import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { WatchlistWorkspace } from "@/features/watchlist/watchlist";
import { OwnerGate } from "@/features/owner/shared";
import { trackingPart } from "@/lib/database/tracking/catalog.server";

export const metadata: Metadata = { title: "Price Watchlist" };
export default async function TrackingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await getOwner();
  return (
    <>
      <PageHeading
        title="Price Watchlist"
        description="Track exact parts, target prices, delivery requirements, and your observed prices."
      />
      {owner ? (
        <WatchlistWorkspace
          initial={await trackingPart((await searchParams).part)}
        />
      ) : (
        <OwnerGate />
      )}
    </>
  );
}
