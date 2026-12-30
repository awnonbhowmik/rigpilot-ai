import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { InventoryWorkspace } from "@/features/inventory/inventory";
import { OwnerGate } from "@/features/owner/shared";
import { trackingPart } from "@/lib/database/tracking/catalog.server";

export const metadata: Metadata = { title: "My Hardware" };
export default async function TrackingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const owner = await getOwner();
  return (
    <>
      <PageHeading
        title="My Hardware"
        description="Keep track of hardware and allocate owned quantities to a saved build."
      />
      {owner ? (
        <InventoryWorkspace
          initial={await trackingPart((await searchParams).part)}
        />
      ) : (
        <OwnerGate />
      )}
    </>
  );
}
