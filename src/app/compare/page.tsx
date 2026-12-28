import type { Metadata } from "next";
import { PageHeading } from "@/components/layout/page-heading";
import { OptimizerComparison } from "@/components/optimizer/results";

export const metadata: Metadata = { title: "Build Comparison" };
export default function ComparePage() {
  return (
    <>
      <PageHeading
        title="Build Comparison"
        description="Compare the parts, costs and evidence for up to three generated configurations."
      />
      <OptimizerComparison />
    </>
  );
}
