import type { Metadata } from "next";
import { getOwner } from "@/lib/auth/auth.server";
import { PageHeading } from "@/components/layout/page-heading";
import { BenchmarkExplorer } from "@/components/performance/explorer";

export const metadata: Metadata = { title: "Benchmark Explorer" };
export default async function PerformancePage() {
  const owner = Boolean(await getOwner());
  return (
    <>
      <PageHeading
        title="Benchmark Explorer"
        description="Compare benchmark records on a shared workload and test configuration."
      />
      <BenchmarkExplorer owner={owner} />
    </>
  );
}
