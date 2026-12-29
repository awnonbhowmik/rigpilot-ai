import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { SystemsWorkspace } from "@/features/performance/systems";
import { OwnerGate } from "@/features/owner/shared";

export const metadata: Metadata = { title: "My Systems" };
export default async function PerformancePage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="My Systems"
        description="Record existing computers and their private benchmark evidence."
      />
      {owner ? <SystemsWorkspace /> : <OwnerGate />}
    </>
  );
}
