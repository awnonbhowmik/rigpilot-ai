import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { PurchaseWorkspace } from "@/features/purchases/purchases";
import { OwnerGate } from "@/features/owner/shared";
import { trackingPart } from "@/lib/database/tracking/catalog.server";

export const metadata: Metadata = { title: "Purchase Tracker" };
export default async function TrackingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await getOwner();
  return (
    <>
      <PageHeading
        title="Purchase Tracker"
        description="Record actual purchases, delivery, refunds, and inventory intake."
      />
      {owner ? (
        <PurchaseWorkspace
          initial={await trackingPart((await searchParams).part)}
        />
      ) : (
        <OwnerGate />
      )}
    </>
  );
}
