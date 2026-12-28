import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { MyBuilds } from "@/components/tracking/builds";
import { OwnerGate } from "@/components/tracking/shared";

export const metadata: Metadata = { title: "My Builds" };
export default async function TrackingPage() {
  const owner = await getOwner();
  return (
    <>
      <PageHeading
        title="My Builds"
        description="Save revisions, resume your configuration, and track spending."
      />
      {owner ? <MyBuilds /> : <OwnerGate />}
    </>
  );
}
