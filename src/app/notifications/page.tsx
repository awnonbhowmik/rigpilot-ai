import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { NotificationsWorkspace } from "@/features/owner/dashboard";
import { OwnerGate } from "@/features/owner/shared";

export const metadata: Metadata = { title: "Notifications" };
export default async function TrackingPage() {
  const owner = await getOwner();
  return (
    <>
      <PageHeading
        title="Notifications"
        description="Review updates from your recorded workspace evidence."
      />
      {owner ? <NotificationsWorkspace /> : <OwnerGate />}
    </>
  );
}
