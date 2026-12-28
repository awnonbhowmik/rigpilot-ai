import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { UpgradeWorkspace } from "@/components/performance/upgrade";

export const metadata: Metadata = { title: "Upgrade Advisor" };
export default async function PerformancePage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="Upgrade Advisor"
        description="Compare an existing computer with a proposed build or component upgrade."
      />
      <UpgradeWorkspace owner={owner} />
    </>
  );
}
