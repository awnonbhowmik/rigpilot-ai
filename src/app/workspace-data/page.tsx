import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { PortabilityWorkspace } from "@/components/tracking/portability";
import { OwnerGate } from "@/components/tracking/shared";

export const metadata: Metadata = { title: "Workspace Data" };
export default async function TrackingPage() {
  const owner = await getOwner();
  return (
    <>
      <PageHeading
        title="Workspace Data"
        description="Download your personal records or preview an import."
      />
      {owner ? <PortabilityWorkspace /> : <OwnerGate />}
    </>
  );
}
