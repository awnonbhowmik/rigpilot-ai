import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { OwnershipWorkspace } from "@/components/performance/ownership";

export const metadata: Metadata = { title: "Energy and Ownership Cost" };
export default async function PerformancePage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="Energy and Ownership Cost"
        description="Compare operating schedules, electricity use, and ownership costs."
      />
      <OwnershipWorkspace owner={owner} />
    </>
  );
}
